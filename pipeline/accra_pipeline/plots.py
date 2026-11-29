"""Stage 5b (M5): compound plots, walls and gates -> cache/stage/walls.pkl

Compound walls are the first thing that makes a residential street read as Accra from the air and at eye level. OSM maps
only 544 wall and fence lines in the detail area (71.6 km), so most walls are generated:

1. Which buildings get a wall: types and district profiles in SPEC (probability by profile), decided by hash(key).
   Walled buildings under 2.2 m apart share a compound, and a small unwalled building within 4 m of one stands inside it.
2. A plot is a rectangle square to the compound's street (the main building's own axes where no street is near) round
   its footprints, each side run on to what it meets first: a street's edge, or halfway to the next house beyond it
   (houses along a street share its frontage out on lines square to it); a side facing open land keeps a yard by type.
   From it goes everything a wall must not stand on (road surfaces, sidewalks, shoulders, roadside drains, bridges,
   cuttings, water, rivers and storm drains, railway, airport pavement: `barriers`), each with SETBACK to spare, and the
   other houses. (Until 29 Oct 2026 the land was first divided by a Voronoi diagram of the footprints: its lines between
   staggered houses ran diagonally, between close facades in a sawtooth, and one tile's diagram took 41 GB.)
3. Plots are worked out lowest key first: two that face each other less than SHARE_GAP apart share one wall (the
   higher one runs up to the lower one's edge), and where two overlap the lower keeps the ground.
4. The walls are the plot boundary, minus the stretches along building facades, minus the side a neighbour with a lower
   key walls, minus what an OSM-mapped wall covers (mapped walls win, and are themselves cut where they cross a road).
5. One gate per compound, on its wall nearest the street in front of the main building (mapped `barrier=gate` nodes are
   kept as they are).

Squared up (Kobina, 29 Oct 2026: "you drew walls in the wrong places and shapes. so many foolish shapes. some even
entering roads"; the walls he redrew by hand were rectangles square to the street, the front along the road's edge, few
corners, no notches): a plot whose building stands near its street takes the street's axes, not the building's; every
plot is then squared (`squared`: sides within SNAP of its axes turned square, the steps between parallel sides closed
up, sides under MIN_SIDE gone; a side along a road keeps following it), set back from the barriers and stepped round
other houses again, and kept as it was where that comes out far off its size or takes much of a later neighbour's
plot; a wall line's leftover zigzags are straightened where the
straight line stays clear (`straight`), a short piece standing free at both ends goes, and where two walls run side by
side within DOUBLE the one of the higher key gives way (`undoubled`). A mapped wall along a road follows the edge of
the road and its drain instead of breaking into pieces where it strays onto them (`mapped_along`). The buildings are those clearance.py
leaves (clear.pkl): walls are laid round the houses that are drawn.

Output per wall: polyline, material, height, and the owning building's type, district and wall colour index (so the
runtime paints it like the house). Everything is deterministic (hash of the building key), down to the order of a block's
walls and gates, by which world.json keys their edits: the same data gives the same numbering. Check a run with
tools/walls/wallcheck.py (what stands in a road, a drain, a building or across another wall) and look at any place with
tools/walls/wallmap.py; `PLOTS_BBOX=x0,y0,x1,y1[;x0,y0,x1,y1...]` walls only the buildings in those boxes and writes walls_debug.pkl, and
`PLOTS_OUT=name.pkl` writes a whole run beside walls.pkl without replacing it.
"""
from __future__ import annotations

import gc
import json
import math
import os
import pickle
import sys
import time
from collections import Counter, defaultdict
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union

from . import clearance, median_survey
from . import memo  # (the local rebuild's cache, off unless ACCRA_MEMO is set: tools/rebuild/rebuild.py)
from .common import parse_length
from .fetch import CACHE
from .frame import DETAIL, in_detail
from .typology import CTX, TYP, hash_arr

STAGE = CACHE / "stage"

MAT = {"panel": 0, "render": 1, "block": 2, "sheet": 3, "hoarding": 4}
# (planned districts' houses walled as nearly as estates' since 29 Oct 2026: Kobina marked every house along Cash Link,
# Tabora, in its own compound; compound 0.62, bungalow 0.68, villa 0.90, block 0.50, unfinished 0.45 before)
# type -> (probability of a wall by district profile [informal, commercial, planned, estate, industrial, sparse],
#          side margin m, back margin m, wall height m, material)
SPEC = {
    "compound": ((0.0, 0.0, 0.90, 0.90, 0.50, 0.50), 2.5, 3.0, 2.0, "render"),
    "bungalow": ((0.0, 0.0, 0.92, 0.92, 0.50, 0.55), 3.5, 4.5, 2.0, "render"),
    "villa": ((0.0, 0.0, 0.95, 0.96, 0.60, 0.80), 5.0, 6.0, 2.3, "panel"),
    "block": ((0.0, 0.0, 0.75, 0.80, 0.40, 0.40), 2.5, 3.0, 2.0, "render"),
    "unfinished": ((0.0, 0.0, 0.60, 0.60, 0.30, 0.40), 2.5, 3.0, 1.8, "block"),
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
YARD_REACH = 25.0           # a plot's side runs on to a street or its neighbour's land this near, and keeps a yard beyond
FRONT_REACH = 30.0           # and runs up to the street if its building stands this near it (14 m before Kobina's walls of 29 Oct 2026 ran to it from further back)
CLUSTER_GAP = 2.2            # walled buildings closer than this share a compound
OUTBUILDING = (45.0, 4.0)    # an unwalled building under this area (m2), within this distance (m) of a walled one, is inside its compound
SETBACK = 0.5                # a wall stands this far clear of every barrier
TILE = 1000.0                # the unit of work: compounds are worked out a tile at a time (2 km before 29 Oct 2026)
SITE_MARGIN = 160.0          # compounds this far beyond a tile's are worked out with it
PLOT_MARGIN = 80.0           # plots are worked out this far beyond them, so the far side of a shared wall is known
STRIP = 2.5                  # a squared plot is closed up to a lower neighbour across a gap narrower than this
SHARE_GAP = 6.0              # two plots that face each other nearer than this share one wall instead of leaving a strip
                             # between two (2.5 m before Kobina's Cash Link marking, 29 Oct 2026: compounds side by side)
SLIVER = 0.6                 # parts of a plot narrower than twice this are dropped
TIDY = 0.15                  # a wall line is simplified to within this (its ends stay, so walls still meet)
ROAD_TIDY = 0.25             # and the barriers before anything is measured from them, the same for every plot along a road
SHARE = 4.0                  # two plots share a wall if they face each other, under SHARE_GAP apart, for at least this length
# half widths (m) of what the game draws along a line mapped without one
WATERWAY_HALF = {"river": 7.0, "canal": 5.0, "stream": 2.5, "drain": 1.5, "ditch": 0.8}
RAIL_HALF = 2.5
STREET_AXES = 25.0           # a plot whose building is within FRONT_REACH of a street takes the axes of the centre line this near
SNAP = 12.0                  # degrees: a plot's side this near its axes is turned square to them
MIN_SIDE = 1.2               # a squared plot's side shorter than this goes
HUG = SETBACK + 0.6          # a side whose middle is this near a barrier follows the barrier (a road's edge): not squared
STRAIGHT = (1.2, 0.7, 0.35)  # a wall line is straightened to within the first of these that keeps it clear
STUB = 3.0                   # a piece of wall shorter than this, with neither end at a house or a wall, goes
DOUBLE, DOUBLE_RUN = 1.2, 2.5  # two walls nearer than this side by side for longer than this: the higher key's gives way
PATHS = {15, 16, 17, 18, 19}  # roads.py PATHS: footways and the like are no street to take the axes of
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
    # the storm drains laid by hand, across their whole top (stormdrains.py: the Odaw, wider than its waterway's half)
    from . import stormdrains
    extra += stormdrains.lying()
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


def opened(g):
    """The shape without its parts narrower than 2 x SLIVER. (Shrunk with round joins: GEOS loses thin parts when it shrinks
    with mitred ones. The mitred growing-back overshoots a hollow corner by a few cm, hence the intersection.)"""
    return g.buffer(-SLIVER, quad_segs=4).buffer(SLIVER, join_style="mitre").intersection(g)


def plot_of(o: np.ndarray, f: np.ndarray, s: np.ndarray, box: tuple[float, float, float, float], margin: tuple[float, float, float],
            front: float | None, members, mem_idx: np.ndarray) -> tuple | None:
    """A compound's plot: a rectangle round the footprints' box (f0, f1, s0, s1 along the axes f and s from o), clear of
    the barriers. Each side runs on to what it meets first within YARD_REACH: a street's edge (set back), or halfway to
    the next house beyond it, so a corner plot reaches both its streets and the houses along a street share its frontage
    out between them on lines square to it (Kobina, 29 Oct 2026, marking Cash Link in Tabora: "walls usually come to the
    edge of the road or at least very close to them by a few meters"). A side facing open land, nothing within reach,
    keeps the yard `margin` gives (front, back, sides). `front` is where the front edge goes when the plot runs up to its
    nearest street: the street's edge then shapes the front. Front and back are measured over the houses' width, the
    sides over the plot's length, then front and back again over its width. Returns the plot, the land it could have
    grown into (clear of the barriers and the other houses) and its rectangle."""
    bars, btree, polys, tree = G["bars"], G["bar_tree"], G["polys"], G["poly_tree"]
    f0, f1, s0, s1 = box
    mf, mb, ms = margin
    R = YARD_REACH
    at = lambda F, S: o + np.multiply.outer(F, f) + np.multiply.outer(S, s)
    rect = lambda a0, a1, b0, b1: Polygon(at(np.array([a0, a1, a1, a0]), np.array([b0, b0, b1, b1])))
    big = rect(f0 - R - STRIP, max(front if front is not None else f1, f1 + R) + STRIP, s0 - R - STRIP, s1 + R + STRIP)
    avail = big
    bi = btree.query(big, predicate="dwithin", distance=SETBACK + 1.0)   # one just outside still sets the land's edge back
    if len(bi):
        x0, y0, x1, y1 = big.bounds
        parts = shapely.get_parts(shapely.clip_by_rect(bars[bi], x0 - 4.0, y0 - 4.0, x1 + 4.0, y1 + 4.0))
        parts = parts[shapely.get_type_id(parts) == 3]
        if len(parts):                                      # closed over 1 m, so a drain's end or a kerb's step does not notch the wall (shrunk round: see opened)
            avail = avail.difference(shapely.union_all(parts).buffer(SETBACK + 1.0, join_style="mitre", mitre_limit=2.0).buffer(-1.0, quad_segs=3))
    if avail.is_empty:
        return None
    # the other houses near, by their extents along f and along s
    oi = tree.query(big, predicate="intersects")
    oi = oi[~np.isin(oi, mem_idx)]
    if len(oi):
        xy, ix = shapely.get_coordinates(polys[oi], return_index=True)
        rf, rs = (xy - o) @ f, (xy - o) @ s
        ext = np.full((len(oi), 4), np.inf)
        ext[:, 1] = ext[:, 3] = -np.inf
        np.minimum.at(ext[:, 0], ix, rf)
        np.maximum.at(ext[:, 1], ix, rf)
        np.minimum.at(ext[:, 2], ix, rs)
        np.maximum.at(ext[:, 3], ix, rs)

    def half(on_s: bool, edge: float, sign: float, lo: float, hi: float) -> float | None:
        """Half the gap to the nearest other house beyond `edge` (along s if on_s, else along f, on the `sign` side) among
        those whose extent across overlaps lo..hi; None if none is within twice the reach."""
        if not len(oi):
            return None
        n0, n1, c0, c1 = (ext[:, 2], ext[:, 3], ext[:, 0], ext[:, 1]) if on_s else (ext[:, 0], ext[:, 1], ext[:, 2], ext[:, 3])
        gap = n0 - edge if sign > 0 else edge - n1
        ok = (c1 > lo + 0.3) & (c0 < hi - 0.3) & (gap > -1.0) & (gap < 2.0 * R)
        return max(float(gap[ok].min()), 0.0) / 2.0 if ok.any() else None

    def street(on_s: bool, edge: float, sign: float, lo: float, hi: float) -> float:
        """How far rays from that side (a metre apart over lo..hi) run before they meet a barrier: the nearest, or the
        whole reach where most never do."""
        t = np.arange(lo + 0.5, hi, 1.0) if hi - lo > 1.0 else np.array([(lo + hi) / 2.0])
        e0, e1 = np.full(len(t), edge - sign * 0.05), np.full(len(t), edge + sign * R)
        a, b = (at(t, e0), at(t, e1)) if on_s else (at(e0, t), at(e1, t))
        start = shapely.points(a)
        on = shapely.intersects(start, avail)               # a ray that starts outside the land (a footprint over a road) says nothing
        if not on.any():
            return R
        d = shapely.distance(start[on], shapely.difference(shapely.linestrings(np.stack([a, b], axis=1))[on], avail))
        d = np.maximum(np.where(np.isnan(d), R, d) - 0.05, 0.0)
        return float(d.min()) if np.median(d) < R - 0.25 else R

    def side(on_s: bool, edge: float, sign: float, lo: float, hi: float, m: float) -> float:
        h, d = half(on_s, edge, sign, lo, hi), street(on_s, edge, sign, lo, hi)
        if h is None and d >= R:
            return m                                        # open land: a yard
        return min(h if h is not None else R, d)

    def front_back(lo: float, hi: float) -> tuple[float, float]:
        a0 = f0 - side(False, f0, -1.0, lo, hi, mb)
        if front is None:
            return a0, f1 + side(False, f1, 1.0, lo, hi, mf)
        h = half(False, f1, 1.0, lo, hi)                    # up to the street, or halfway to a house that stands before it
        return a0, front if h is None else min(front, f1 + h)
    a0, a1 = front_back(s0, s1)
    b0 = s0 - side(True, s0, -1.0, a0, a1, ms)
    b1 = s1 + side(True, s1, 1.0, a0, a1, ms)
    c0, c1 = front_back(b0, b1)
    a0, a1 = max(a0, c0), min(a1, c1)
    plot = opened(avail.intersection(rect(a0, a1, b0, b1)))
    land = avail
    if len(oi):
        hit = oi[shapely.intersects(polys[oi], big)]
        if len(hit):
            houses = shapely.union_all(shapely.buffer(polys[hit], 0.3, join_style="mitre"))
            plot, land = opened(plot.difference(houses)), avail.difference(houses)
    keep = [p for p in polygons(plot) if p.area >= 20.0 and p.intersection(members).area > 1.0]
    if not keep:
        return None
    return unary_union(keep), land, (a0, a1, b0, b1)


def shared(plot, land, o: np.ndarray, f: np.ndarray, s: np.ndarray, lim: tuple[float, float, float, float], front: float | None, lows, low_land):
    """The plot with each side moved out to a neighbour's edge (`lows`: the plots near it that keep their walls) where that
    edge faces it less than SHARE_GAP away over SHARE or more: the rectangle then runs into the neighbour, which is cut out of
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
            hit = d - shapely.length(shapely.intersection(rays, plot)) < SHARE_GAP
            if hit.sum() >= SHARE:
                out[1] = front + float(d[hit].max()) + 0.3
                moved = True
            continue
        e0, e1 = np.full(len(t), edge), np.full(len(t), edge + sign * (SHARE_GAP + 1.0))
        a, b = (at(t, e0), at(t, e1)) if along_f else (at(e0, t), at(e1, t))
        d = shapely.distance(shapely.points(a), shapely.intersection(shapely.linestrings(np.stack([a, b], axis=1)), u))
        if (d < SHARE_GAP).sum() >= SHARE:                      # nan where the ray meets no neighbour; then out to the far end of its edge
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


def street_axes(o: np.ndarray, q: np.ndarray) -> tuple[np.ndarray, np.ndarray] | None:
    """(f, s): f across the nearest street's centre line at q, pointing from o to the street, s along it."""
    cl, ct = G["cl"], G["cl_tree"]
    pt = Point(q)
    i = ct.query_nearest(pt, max_distance=STREET_AXES, all_matches=False)
    if len(i) == 0:
        return None
    ln = cl[int(i[0])]
    d = ln.project(pt)
    a, b = ln.interpolate(max(d - 3.0, 0.0)), ln.interpolate(min(d + 3.0, ln.length))
    t = np.array([b.x - a.x, b.y - a.y])
    tl = float(np.hypot(*t))
    if tl < 1e-3:
        return None
    t /= tl
    f = np.array([-t[1], t[0]])
    if float(f @ (np.array([a.x + b.x, a.y + b.y]) / 2.0 - o)) < 0.0:
        f = -f
    return f, np.array([-f[1], f[0]])


def _meet(m0, u0, m1, u1):
    """Where the line through m0 along u0 meets the one through m1 along u1 (None when they are parallel)."""
    den = u0[0] * u1[1] - u0[1] * u1[0]
    if abs(den) < 1e-6:
        return None
    t = ((m1[0] - m0[0]) * u1[1] - (m1[1] - m0[1]) * u1[0]) / den
    return m0 + t * u0


def squared(plot, f: np.ndarray, s: np.ndarray, hug) -> Polygon | None:
    """The plot as a builder would set it out: each side within SNAP of the axes f, s turned square to them about its
    middle, the steps between parallel sides closed up (one side at their length-weighted line), sides under MIN_SIDE
    gone (their neighbours meet). A side whose middle is within HUG of `hug` (the barriers near it: a road's edge) keeps
    its line. None when that does not come out as one simple shape near the old one."""
    g = plot.simplify(0.5)
    if g.geom_type != "Polygon" or g.interiors:
        return None
    c = np.asarray(g.exterior.coords)[:-1]
    if len(c) < 3:
        return None
    d = np.roll(c, -1, axis=0) - c
    ln = np.hypot(d[:, 0], d[:, 1])
    k = ln > 1e-6
    c, d, ln = c[k], d[k], ln[k]
    u = d / ln[:, None]
    mid = c + d / 2.0
    fixed = np.zeros(len(c), bool)
    if hug is not None:
        fixed = shapely.distance(shapely.points(mid), hug) < HUG
    cs = math.cos(math.radians(SNAP))
    for i in range(len(u)):
        if fixed[i]:
            continue
        for a in (f, s):
            dp = float(u[i] @ a)
            if abs(dp) > cs:
                u[i] = a * math.copysign(1.0, dp)
                break
    sides = [[mid[i], u[i], ln[i], fixed[i]] for i in range(len(u))]
    par = math.sin(math.radians(4.0))
    for _ in range(4 * len(sides)):
        n = len(sides)
        if n < 3:
            return None
        verts = [_meet(sides[i - 1][0], sides[i - 1][1], sides[i][0], sides[i][1]) for i in range(n)]
        done = True
        for i in range(n):
            j = (i + 1) % n
            (m0, u0, l0, x0), (m1, u1, l1, x1) = sides[i], sides[j]
            cross = abs(u0[0] * u1[1] - u0[1] * u1[0])
            if cross < par and x0 == x1:                 # parallel neighbours: a step, or one side drawn in two
                if float(u0 @ u1) < 0.0:                    # it doubles back: the shorter goes
                    del sides[j if l1 < l0 else i]
                else:
                    nrm = np.array([-u0[1], u0[0]])
                    w = l0 + l1
                    m = (m0 * l0 + m1 * l1) / w
                    m = m + nrm * (((m0 @ nrm) * l0 + (m1 @ nrm) * l1) / w - m @ nrm)
                    sides[i] = [m, u0, w, x0]
                    del sides[j]
                done = False
                break
        if not done:
            continue
        if any(v is None for v in verts):
            return None
        V = np.array(verts)
        side_len = np.hypot(*(np.roll(V, -1, axis=0) - V).T)
        short = [i for i in range(n) if side_len[i] < MIN_SIDE and not sides[i][3]]
        if short:
            del sides[short[0]]
            continue
        R = Polygon(V)
        if not R.is_valid or R.is_empty:
            return None
        if shapely.hausdorff_distance(R.exterior, g.exterior) > 4.0:
            return None                                  # two sides that met far away: not this plot any more
        return R
    return None


def straight(pc: LineString, xy: np.ndarray) -> np.ndarray:
    """The line's points straightened to within the widest of STRAIGHT that keeps it out of every house (more than
    0.2 m in) and off every barrier, with no house between it and the line as it was."""
    if len(xy) < 3:
        return xy
    polys, tree, bars, btree = G["polys"], G["poly_tree"], G["bars"], G["bar_tree"]
    for tol in STRAIGHT:
        s = shapely.simplify(LineString(xy), tol, preserve_topology=False)
        sx = np.asarray(s.coords)
        if len(sx) >= len(xy) or len(sx) < 2:
            continue
        bi = tree.query(s, predicate="dwithin", distance=0.5)
        if len(bi) and shapely.intersects(shapely.buffer(polys[bi], -0.2, quad_segs=1), s).any():
            continue
        ri = btree.query(s, predicate="intersects")
        if len(ri) and shapely.intersects(bars[ri], s).any():
            continue
        ring = shapely.make_valid(Polygon(np.vstack([xy, sx[::-1]])))
        if len(bi) and shapely.contains(ring, shapely.point_on_surface(polys[bi])).any():
            continue
        return sx
    return xy


def undoubled(walls: list, key: np.ndarray, stats: Counter) -> list:
    """Where two generated walls run side by side under DOUBLE apart for over DOUBLE_RUN, the stretch of the one whose
    house has the higher key goes, and its cut ends are carried on to the other wall."""
    gen = np.array([w["src"] == 0 for w in walls])
    idx = np.flatnonzero(gen)
    lines = np.array([LineString(walls[i]["xy"]) for i in idx], dtype=object)
    rk = np.empty(len(idx), np.int64)                       # rank by (house key, index)
    rk[np.lexsort((idx, key[np.array([walls[i]["owner"] for i in idx], np.int64)]))] = np.arange(len(idx))
    tree = shapely.STRtree(lines)
    a, b = tree.query(lines, predicate="dwithin", distance=DOUBLE)
    m = (a != b) & (rk[a] > rk[b])
    a, b = a[m], b[m]
    run = shapely.length(shapely.intersection(lines[a], shapely.buffer(lines[b], DOUBLE, cap_style="flat", quad_segs=2)))
    m = run > DOUBLE_RUN
    a, b = a[m], b[m]
    cut = defaultdict(list)
    for x, y in zip(a.tolist(), b.tolist()):
        cut[x].append(y)
    out = list(walls)
    for x, ys in cut.items():
        ln = lines[x]
        drop = []
        for y in ys:
            inter = ln.intersection(shapely.buffer(lines[y], DOUBLE, cap_style="flat", quad_segs=2))
            for pc in pieces(inter):
                if pc.length < DOUBLE_RUN:
                    continue                                 # a wall coming up to the other one, not along it
                c = np.asarray(pc.coords)
                v = c[-1] - c[0]
                nv = float(np.hypot(*v))
                p0 = lines[y].project(Point(c[0]))
                p1 = lines[y].project(Point(c[-1]))
                q0, q1 = lines[y].interpolate(p0), lines[y].interpolate(p1)
                vw = np.array([q1.x - q0.x, q1.y - q0.y])
                nw = float(np.hypot(*vw))
                if nv > 1e-6 and nw > 1e-6 and abs(float(v @ vw)) / (nv * nw) > 0.85:
                    drop.append(pc.buffer(0.05, cap_style="flat"))
        if not drop:
            continue
        gone = unary_union(drop)
        rest = ln.difference(gone)
        w = walls[idx[x]]
        out[idx[x]] = None
        other = unary_union([lines[y] for y in ys])
        for pc in pieces(shapely.line_merge(rest) if rest.geom_type == "MultiLineString" else rest):
            c = np.asarray(pc.coords)
            for end in (0, -1):                              # a cut end carried on to the wall it ran beside
                e = Point(c[end])
                dd = other.distance(e)
                if 1e-3 < dd < DOUBLE + 0.3 and gone.distance(e) < 0.1:
                    t = shapely.get_coordinates(shapely.shortest_line(e, other))[1]
                    c = np.vstack([t, c]) if end == 0 else np.vstack([c, t])
            if LineString(c).length >= 1.0:
                out.append({**w, "xy": c})
        stats["undoubled"] += 1
    return [w for w in out if w is not None]


def mapped_along(ls: LineString, streets) -> list[LineString]:
    """A mapped wall against the barriers near it (streets, drains...): where it strays onto one along it (drawn a metre
    out), it follows its edge, SETBACK out, instead; where it crosses one (a gateway) it stops at its edges."""
    S = unary_union(list(streets)).buffer(SETBACK, quad_segs=3)
    out = [pc for pc in pieces(ls.difference(S)) if pc.length >= 1.0]
    for pc in pieces(ls.intersection(S)):
        c = np.asarray(pc.coords)
        chord = float(np.hypot(*(c[-1] - c[0])))
        if pc.length < 2.0 or chord < 0.7 * pc.length:
            continue
        a, b = Point(c[0]), Point(c[-1])
        ring = None
        for r in [g.exterior for g in polygons(S)] + [h for g in polygons(S) for h in g.interiors]:
            if r.distance(a) < 0.05 and r.distance(b) < 0.05:
                ring = LineString(r.coords)
                break
        if ring is None:
            continue
        s0, s1 = ring.project(a), ring.project(b)
        lo, hi = min(s0, s1), max(s0, s1)
        inner = substring(ring, lo, hi)
        wrap = [g for g in (substring(ring, hi, ring.length), substring(ring, 0.0, lo)) if g.geom_type == "LineString"]
        outer = shapely.line_merge(shapely.multilinestrings(wrap)) if wrap else inner
        path = min((g for g in (inner, outer) if g.geom_type == "LineString"), key=lambda g: g.length, default=None)
        if path is None or path.length > 1.5 * chord:
            continue                                         # not along the edge: it crosses the street
        out.append(path)
    merged = shapely.line_merge(unary_union(out)) if out else None
    return pieces(merged)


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
    wm = np.concatenate([members[r] for r in roots])
    wr = np.concatenate([np.full(len(members[r]), r) for r in roots])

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
        if (ax := street_axes(o, q)) is not None:
            f, s = ax                                     # a house by its street: the plot is square to the street
            stats["street_axes"] += r in own_s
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
            plot = plot_of(o, f, s, (F.min(), F.max(), S.min(), S.max()), (bm * jit, bm * jit, sm * jit), front,
                           unary_union([polys[int(i)] for i in mem]) if len(mem) > 1 else polys[main], mem)
        except shapely.errors.GEOSException:
            stats["failed"] += r in own_s
            continue
        if plot is None:
            stats["clipped_away"] += r in own_s
            continue
        plots[r], land[r], lim = plot
        frames[r] = (o, f, s, lim, float(F.max()) if front is not None else None)
        mains[r] = main
        if "dbg" in G:
            G["dbg"][r] = {"f": f, "s": s, "dg": dg, "front": front, "cell": land[r], "plot": plots[r], "street": (p, q)}

    walls, gates = [], []
    pr = np.array(sorted(plots), np.int64)
    if len(pr) == 0:
        return {"walls": walls, "gates": gates, "stats": stats}
    pg = np.array([plots[int(r)] for r in pr], dtype=object)
    # two plots that face each other less than SHARE_GAP apart share one wall: the edge of the one with the lower key (they
    # go first, so each sees its neighbours as they end up)
    rank = {int(k): i for i, k in enumerate(sorted(range(len(pr)), key=lambda k: (int(key[mains[int(pr[k])]]), int(pr[k]))))}
    a, b = shapely.STRtree(pg).query(pg, predicate="dwithin", distance=SHARE_GAP)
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
    # each plot squared, lowest key first, cut where it would run into a lower one as that was squared and closed up to
    # it across a gap under STRIP (so the two still share the one wall), set back from the barriers and stepped round a
    # neighbour's house as plot_of does, its own houses taken in whole; kept as it was where that leaves its size far off
    # or takes much of a later neighbour's plot
    bars, btree = G["bars"], G["bar_tree"]
    sq = pg.copy()
    sq_tree = shapely.STRtree(pg)
    for k in sorted(range(len(pr)), key=rank.get):
        r = int(pr[k])
        P = pg[k]
        if P is None or P.is_empty:
            continue
        _o, f, s, _lim, _front = frames[r]
        try:
            bi = btree.query(P, predicate="dwithin", distance=HUG + 0.5)
            R = squared(P, f, s, shapely.union_all(bars[bi]) if len(bi) else None)
            if R is None:
                stats["square_kept"] += int(r) in own_s
                stats["square_no_shape"] += int(r) in own_s
                continue
            near = [int(j) for j in sq_tree.query(R.buffer(STRIP)) if int(j) != k]
            lows = [sq[j] for j in near if rank[j] < rank[k]]
            if lows:
                L = unary_union(lows)
                R = unary_union([R, L]).buffer(STRIP / 2, join_style="mitre").buffer(-STRIP / 2, join_style="mitre").difference(L)
            # set back from the barriers (closed over 1 m, as in plot_of), a neighbour's house left out, its own houses
            # inside it (a corner that stands out is walled to on both sides)
            mem = unary_union([polys[int(i)] for i in members[r]])
            bi = btree.query(R, predicate="dwithin", distance=SETBACK + 1.0)
            if len(bi):
                R = R.difference(shapely.union_all(bars[bi]).buffer(SETBACK + 1.0, join_style="mitre", mitre_limit=2.0).buffer(-1.0, quad_segs=3))
            hb = [int(i) for i in tree.query(R, predicate="intersects") if lab[int(i)] != r]
            if hb:
                R = R.difference(unary_union([polys[i].buffer(0.3, join_style="mitre") for i in hb]))
            R = unary_union([opened(R), mem])
            parts = [p for p in polygons(R) if p.intersects(mem)]
            R = max(parts, key=lambda p: p.intersection(mem).area) if parts else None
            why = "square_size" if R is None or not 0.75 * P.area <= R.area <= 1.3 * P.area else \
                "square_own" if mem.difference(R).area > 0.5 + 0.01 * mem.area else ""
            if not why:
                hi = [pg[j] for j in near if rank[j] > rank[k]]
                why = "square_later" if hi and R.difference(mem).intersection(unary_union(hi)).area > 1.0 + 0.03 * R.area else ""
            ok = not why
            stats[why] += bool(why) and int(r) in own_s
        except shapely.errors.GEOSException:
            ok, why = False, "square_error"
        if "dbg" in G and r in G["dbg"]:
            G["dbg"][r].update(grown=P, squared=R, why=why if not ok else "")
        if ok:
            sq[k] = R
            stats["squared"] += int(r) in own_s
        else:
            stats["square_kept"] += int(r) in own_s
    pg = sq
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
            xy = np.asarray(pc.simplify(TIDY).coords)
            xy = extended(LineString(straight(pc, xy)), facades, others)
            walls.append({"xy": xy, "mat": MAT[mat], "h": int(round(h * 10)), "typ": code, "ctx": int(ctx[main]), "pal": int(G["pal"][main]),
                          "src": 0, "owner": main})
        # the gate: on the wall nearest the street in front of the main building
        target = Point(shapely.get_coordinates(shapely.shortest_line(Point(cx[main], cy[main]), sp[street[r][3]]))[1])
        # (a plot that runs up to its street has its gate in the front wall there; one kept from it by a neighbour's
        # plot, or standing back, on whichever of its walls is nearest the street)
        best = None
        for wi in range(first, len(walls)):
            ls = LineString(walls[wi]["xy"])
            dd = ls.distance(target)
            if dd < MAX_STREET_DIST + 6.0 and (best is None or dd < best[0]):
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
        # (its head runs along its wall as the plot's outline does, which puts its street on the left: the runtime turns
        # the gate's street face to the head's left (src/gen/walls.ts). Checked 7 Nov 2026: 98.8 % of gates then face
        # the nearest street, the rest mostly in walls between two compounds. Turning heads to keep the main building
        # on the right (a house fronting its street has its middle out past the gate wall's line) or the plot itself
        # on the right both came out worse, 403,684 and 404,481 against 404,668 of 409,409)
        gates.append({"x": gp.x, "y": gp.y, "head": math.atan2(gb.y - ga.y, gb.x - ga.x), "w": gw, "typ": code, "ctx": int(ctx[main]),
                      "pal": int(G["pal"][main]), "src": 0})
        stats["gates"] += 1
    walls = [w for w in walls if w is not None]
    stats["walls"] = len(walls)
    stats["wall_m"] = int(sum(LineString(w["xy"]).length for w in walls))
    return {"walls": walls, "gates": gates, "stats": stats}


def tile_job(tile: tuple[int, int]) -> tuple[tuple[int, int], dict]:
    return tile, do_tile(tile)


# the median barriers the roads stage leaves for the walls (roads.py MEDIAN_WALLS, then the roads read off Street View:
# median_survey.py): its kind -> the wall type (src/gen/wallStyles.ts WALL_MAT: 0 the concrete median barrier, 1 the
# steel guard rail, 2 the concrete barrier with its wire mesh fence) and height (dm: the barrier's top, the rail's
# beam's top, the mesh's top; the median barrier has its mesh only above 1 m)
MEDIAN_MAT, MEDIAN_H = {0: 9, 1: 10, 2: 9}, {0: 8, 1: 8, 2: 21}
MEDIAN_SRC = 2               # the wall pack's source of a median barrier (0 generated, 1 mapped in OSM)
MEDIAN_BY_HAND = 1.5         # a stretch a median barrier or guard rail laid in the editor stands within this of is its


def median_walls(roads_stage: dict, world: Path | None = None) -> list[dict]:
    """The roads stage's median barriers (roads.pkl `barriers`) as walls, their stretches along a median barrier or a
    steel guard rail Kobina laid in the editor (world.json blocks' `walls.added`) left to his: they go after every other
    wall, so the city's walls keep their numbers in each block (world.json keys their edits by those)"""
    bars = roads_stage.get("barriers") or []
    if not bars:
        return []
    bars = median_survey.apply(bars)
    hand = []
    try:
        W = json.loads((world or CACHE.parent.parent / "public" / "edits" / "world.json").read_text())
        for b in (W.get("blocks") or {}).values():
            for a in ((b.get("walls") or {}).get("added") or []):
                if a.get("mat") in MEDIAN_MAT.values() and not a.get("hidden") and len(a.get("pts") or []) >= 2:
                    hand.append(LineString(a["pts"]))
    except FileNotFoundError:
        pass
    mine = unary_union([h.buffer(MEDIAN_BY_HAND) for h in hand]) if hand else None
    out = []
    for g, kind in bars:
        for pc in (pieces(g.difference(mine)) if mine is not None and g.intersects(mine) else [g]):
            if pc.length >= 3.0:
                out.append({"xy": np.asarray(pc.coords), "mat": MEDIAN_MAT[kind], "h": MEDIAN_H[kind], "typ": TYP["civic"], "ctx": CTX["planned"],
                            "pal": 0, "src": MEDIAN_SRC, "owner": -1})
    return out


def run() -> None:
    t0 = time.time()
    with open(STAGE / ("buildings_t.pkl"), "rb") as f:
        B = clearance.apply(pickle.load(f)["buildings"])
    with open(STAGE / "roads.pkl", "rb") as f:
        roads_stage = pickle.load(f)
    with open(STAGE / "overview.pkl", "rb") as f:
        ov = pickle.load(f)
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
    medians = median_walls(roads_stage)
    del roads_stage
    poly_tree = shapely.STRtree(polys)
    lab = compounds(polys, walled, area, poly_tree)
    wi = np.flatnonzero(walled)
    order = wi[np.argsort(lab[wi], kind="stable")]
    cut = np.flatnonzero(np.r_[True, lab[order][1:] != lab[order][:-1]])
    members = {int(lab[order[c]]): order[c:e] for c, e in zip(cut, np.r_[cut[1:], len(order)])}
    tiles = defaultdict(list)
    for r in members:
        tiles[(int((cx[r] - DETAIL[0]) // TILE), int((cy[r] - DETAIL[1]) // TILE))].append(r)
    cl = np.array([LineString(r["xy"]) for r in ov["roads"] if r["cls"] not in PATHS and not r["flags"] & 4 and len(r["xy"]) >= 2], dtype=object)
    G.update(polys=polys, typ=typ, ctx=ctx, key=key, area=area, cx=cx, cy=cy, walled=walled, pal=pal, lab=lab, members=members,
             street_polys=street_polys, street_tree=shapely.STRtree(street_polys), bars=bars, bar_tree=shapely.STRtree(bars),
             poly_tree=poly_tree, tile_roots={t: np.array(sorted(v), np.int64) for t, v in tiles.items()}, cl=cl, cl_tree=shapely.STRtree(cl))
    print(f"  {len(members):,} compounds in {len(tiles)} tiles, {len(street_polys):,} street polygons, {len(bars):,} barriers at {time.time() - t0:.0f} s",
          file=sys.stderr)

    # the workers are forked: what they do not need goes first, and the rest is frozen out of the collector, whose
    # passes in each worker would otherwise touch (and so copy) every object (29 Oct 2026: 14 GB of swap, the run stalled)
    del B
    gc.collect()
    gc.freeze()
    workers = int(os.environ.get("PLOTS_WORKERS") or max(1, min(9, (os.cpu_count() or 4) - 1)))
    out = {"walls": [], "gates": []}
    got = {}
    stats = Counter()
    with get_context("fork").Pool(workers, maxtasksperchild=8) as pool:      # (a worker's memory goes back every few tiles)
        jobs = sorted(tiles, key=lambda t: -len(tiles[t]))
        for t, r in (memo.plots_tiles(pool, jobs) if memo.ON else pool.imap_unordered(tile_job, jobs)):
            got[t] = r
            stats.update(r["stats"])
    # joined in tile order, not the order the workers finish in: world.json keys wall and gate edits by their place in the
    # block, and a block where two tiles' walls meet came out numbered differently on each run (30 Oct 2026)
    for t in sorted(got):
        out["walls"] += got[t]["walls"]
        out["gates"] += got[t]["gates"]
    del got
    print(f"  generated: {stats['plots']:,} compounds, {len(out['walls']):,} wall lines ({stats['wall_m'] / 1000:.1f} km), {stats['gates']:,} gates, "
          f"{stats['no_street']:,} without a street, {stats['clipped_away']:,} clipped away, "
          f"{stats['failed']:,} failed at {time.time() - t0:.0f} s; {stats['street_axes']:,} square to their street, "
          f"{stats['squared']:,} squared up, {stats['square_kept']:,} kept as they were "
          f"({', '.join(f'{k[7:]} {v:,}' for k, v in sorted(stats.items()) if k.startswith('square_') and k != 'square_kept')})", file=sys.stderr)
    out["walls"] = undoubled(out["walls"], key, stats)
    # a short piece standing free at both ends (no house, other wall or gate within 0.4 m of either) goes
    wl = np.array([LineString(w["xy"]) for w in out["walls"]], dtype=object)
    short = np.flatnonzero(shapely.length(wl) < STUB)
    if len(short):
        gp = [shapely.buffer(shapely.points(np.array([(g["x"], g["y"]) for g in out["gates"]], np.float64)),
                             np.array([g["w"] / 2 for g in out["gates"]]))] if out["gates"] else []
        anchors = shapely.STRtree(np.concatenate([wl, polys, *gp]))
        held = np.zeros(len(short), bool)
        for end in (0, -1):
            e = shapely.points(np.array([np.asarray(out["walls"][i]["xy"])[end] for i in short], np.float64))
            a, b = anchors.query(e, predicate="dwithin", distance=0.4)
            m = b != short[a]
            held[a[m]] = True
        drop = set(short[~held].tolist())
        out["walls"] = [w for i, w in enumerate(out["walls"]) if i not in drop]
        stats["stubs"] = len(drop)
    print(f"  {stats['undoubled']:,} walls gave way to one beside them, {stats['stubs']:,} free-standing stubs dropped at {time.time() - t0:.0f} s",
          file=sys.stderr)

    # ---------------------------------------------------------------- mapped walls and gates win
    mapped = []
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
        hit = G["bar_tree"].query(ls, predicate="dwithin", distance=SETBACK)
        # a mapped wall drawn across a road stops at its edges (that is its gateway); one drawn along it follows its edge,
        # past the roadside drain (every barrier: a road's edge alone left 0.95 km of mapped wall in drains)
        parts = mapped_along(ls, G["bars"][hit]) if len(hit) else [ls]
        mapped += [{**rec, "xy": np.asarray(pc.coords)} for pc in parts if pc.length >= 1.0]
    if mapped:
        mu = unary_union([LineString(w["xy"]).buffer(1.5) for w in mapped])
        kept = memo.mapped_kept(out["walls"], mu, pieces) if memo.ON else []
        for w in out["walls"] if not memo.ON else ():
            ls = LineString(w["xy"])
            for pc in pieces(ls.difference(mu)):
                if pc.length >= 1.0:
                    kept.append({**w, "xy": np.asarray(pc.coords)})
        out["walls"] = kept + mapped
    # the median barriers, after every other wall
    out["walls"] += medians
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    mg = []

    def street_left(x: float, y: float) -> float:
        """a head with the nearest street on its left (a mapped gate's only use of it: the runtime stands the gate along
        the wall nearest and faces it to that side)"""
        p = Point(x, y)
        i = G["street_tree"].nearest(p)
        if i is None:
            return 0.0
        q = shapely.get_coordinates(shapely.shortest_line(p, G["street_polys"][i]))[1]
        return math.atan2(q[1] - y, q[0] - x) - math.pi / 2 if (q[0] - x) or (q[1] - y) else 0.0

    for nid, t, x, y in osm["points"]:
        if t.get("barrier") == "gate" and in_detail(x, y):
            mg.append({"x": x, "y": y, "head": street_left(x, y), "w": 3.0, "typ": TYP["compound"], "ctx": CTX["planned"], "pal": 0, "src": 1})
    out["gates"] += mg
    out["stats"] = {"plots": int(stats["plots"]), "generated_lines": int(len(out["walls"]) - len(mapped) - len(medians)), "generated_km": round(stats["wall_m"] / 1000, 1),
                    "mapped_lines": len(mapped), "mapped_km": round(sum(LineString(w["xy"]).length for w in mapped) / 1000, 1),
                    "gates": int(stats["gates"]), "mapped_gates": len(mg), "walled_buildings": int(walled.sum()), "buildings": n,
                    "median_lines": len(medians), "median_km": round(sum(LineString(w["xy"]).length for w in medians) / 1000, 1)}
    dst = STAGE / (os.environ.get("PLOTS_OUT") or ("walls_debug.pkl" if bb else "walls.pkl"))
    tmp = dst.with_suffix(".tmp")
    with open(tmp, "wb") as f:
        pickle.dump(out, f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.replace(dst)
    print(f"plots: {out['stats']} in {time.time() - t0:.0f} s -> {dst.name}", file=sys.stderr)


if __name__ == "__main__":
    run()
