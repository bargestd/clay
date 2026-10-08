"""Stage 5b (M5): compound plots, walls and gates -> cache/stage/walls.pkl

Compound walls are the first thing that makes a residential street read as Accra from the air and at eye level. OSM maps
only 544 wall and fence lines in the detail area (45.6 km), so most walls are generated:

1. Which buildings get a wall: types and district profiles in WALLED (probability by profile), decided by hash(key).
2. A plot rectangle in the frame of the nearest street (x along the street, y towards it), sized from the building's extent
   plus margins by type, then clipped by half-planes: the bisector to each neighbouring building, 0.4 m off an unwalled
   neighbour, 0.45 m inside the edge of any street polygon (so the front wall stands just behind the drain and sidewalk).
3. Buildings under 2.2 m apart share a compound: their plots are merged.
4. The walls are the plot boundary, minus the stretches that run along building facades, minus what is already covered
   by a wall from a neighbouring plot, minus what an OSM-mapped wall covers (mapped walls win).
5. One gate per compound on the frontage nearest the front of the main building (mapped `barrier=gate` nodes snap to walls).

Output per wall: polyline, material, height, and the owning building's type, district and wall colour index (so the
runtime paints it like the house). Everything is deterministic (hash of the building key).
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
from scipy.spatial import cKDTree
from shapely.geometry import LineString, MultiLineString, Point, Polygon
from shapely.ops import substring, unary_union

from .common import parse_length
from .fetch import CACHE
from .frame import DETAIL, PACK
from .typology import CTX, TYP, hash_arr, quantised_outer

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
CLUSTER_GAP = 2.2            # buildings closer than this share a compound
STREET_SETBACK = 0.45        # front wall stands this far inside the street polygon
G: dict = {}                 # shared with forked workers


def clip_half(poly: np.ndarray, p0: np.ndarray, u: np.ndarray) -> np.ndarray:
    """Keep the part of a convex polygon with (x - p0) . u <= 0 (Sutherland-Hodgman)."""
    if len(poly) == 0:
        return poly
    s = (poly - p0) @ u
    out = []
    n = len(poly)
    for k in range(n):
        a, b = poly[k], poly[(k + 1) % n]
        sa, sb = s[k], s[(k + 1) % n]
        if sa <= 0:
            out.append(a)
        if (sa < 0 < sb) or (sb < 0 < sa):
            out.append(a + (b - a) * (sa / (sa - sb)))
    return np.array(out) if out else np.empty((0, 2))


def pieces(g) -> list[LineString]:
    if g.is_empty:
        return []
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "LineString" and p.length > 0]


def do_tile(tile: tuple[int, int]) -> dict:
    tx, ty = tile
    x0, y0 = DETAIL[0] + tx * PACK, DETAIL[1] + ty * PACK
    polys, ringq = G["polys"], G["ringq"]
    ids = G["tile_ids"][tile]
    typ, ctx, key, area, cx, cy = G["typ"], G["ctx"], G["key"], G["area"], G["cx"], G["cy"]
    walled = G["walled"]
    sp, st = G["street_polys"], G["street_tree"]
    P = polys[ids]

    # streets within reach of each walled building
    si, sj = st.query(P, predicate="dwithin", distance=MAX_STREET_DIST)
    if len(si) == 0:
        return {"walls": [], "gates": [], "stats": Counter()}
    sl = shapely.shortest_line(P[si], sp[sj])
    sc = shapely.get_coordinates(sl, return_index=True)
    last = np.r_[np.flatnonzero(np.diff(sc[1])), len(sc[1]) - 1]
    first = np.r_[0, last[:-1] + 1]
    s_p, s_q = sc[0][first], sc[0][last]                    # point on the building, point on the street
    s_d = np.hypot(*(s_q - s_p).T)
    street_of = defaultdict(list)
    for k in range(len(si)):
        street_of[int(si[k])].append(k)

    # neighbouring buildings (all buildings) within reach
    tree = G["tree"]
    ii, jj = [], []
    for a, i in enumerate(ids):
        near = tree.query_ball_point([cx[i], cy[i]], r=40.0 + math.sqrt(area[i]))
        for j in near:
            if j != i:
                ii.append(a)
                jj.append(j)
    ii, jj = np.array(ii, np.int64), np.array(jj, np.int64)
    if len(ii):
        dist = shapely.distance(P[ii], polys[jj])
        keep = dist <= 30.0
        ii, jj, dist = ii[keep], jj[keep], dist[keep]
        nl = shapely.shortest_line(P[ii], polys[jj])
        nc = shapely.get_coordinates(nl, return_index=True)
        nlast = np.r_[np.flatnonzero(np.diff(nc[1])), len(nc[1]) - 1]
        nfirst = np.r_[0, nlast[:-1] + 1]
        n_p, n_q = nc[0][nfirst], nc[0][nlast]
    nb_of = defaultdict(list)
    for k in range(len(ii)):
        nb_of[int(ii[k])].append(k)

    # clusters: walled buildings under CLUSTER_GAP apart
    parent = {int(i): int(i) for i in ids}

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    for k in range(len(ii)):
        j = int(jj[k])
        if dist[k] < CLUSTER_GAP and walled[j] and j in parent:
            ra, rb = find(int(ids[ii[k]])), find(j)
            if ra != rb:
                parent[max(ra, rb)] = min(ra, rb)

    plots: dict[int, list] = defaultdict(list)       # cluster root -> list of (building index, plot polygon coords)
    stats = Counter()
    for a, i in enumerate(ids):
        i = int(i)
        if a not in street_of:
            stats["no_street"] += 1
            continue
        k0 = min(street_of[a], key=lambda k: s_d[k])
        p, q, dg = s_p[k0], s_q[k0], max(float(s_d[k0]), 1e-6)
        n = (q - p) / dg
        d = np.array([-n[1], n[0]])
        ring = ringq[i]
        rel = ring - p
        xs, ys = rel @ d, rel @ n
        xb0, xb1, yb0 = xs.min(), xs.max(), ys.min()
        code = int(typ[i])
        _, sm, bm, _, _ = SPEC_BY_CODE[code]
        jit = 0.8 + 0.4 * hash_arr(np.array([key[i]], np.uint32), 53)[0]
        s_m, b_m = sm * jit, bm * jit
        yf = min(dg + 2.0, 28.0) if dg <= 28.0 else s_m
        rect = np.array([[xb0 - s_m, yb0 - b_m], [xb1 + s_m, yb0 - b_m], [xb1 + s_m, yf], [xb0 - s_m, yf]])
        poly = p + rect[:, :1] * d + rect[:, 1:] * n
        root = find(i)
        # streets on any side
        for k in street_of[a]:
            u = s_q[k] - s_p[k]
            dl = float(np.hypot(*u))
            if dl < 1e-6:
                continue
            u = u / dl
            poly = clip_half(poly, s_p[k] + u * max(dl - STREET_SETBACK, 0.0), u)
            if len(poly) < 3:
                break
        if len(poly) < 3:
            stats["clipped_away"] += 1
            continue
        # neighbours
        rect_poly = Polygon(poly)
        for k in nb_of.get(a, ()):
            j = int(jj[k])
            if j in parent and find(j) == root:
                continue
            pi_, pj_ = n_p[k], n_q[k]
            dl = float(dist[k])
            u = pj_ - pi_
            ul = float(np.hypot(*u))
            if ul < 1e-6:
                u = np.array([cx[j] - cx[i], cy[j] - cy[i]])
                ul = float(np.hypot(*u))
                if ul < 1e-6:
                    continue
            u = u / ul
            if walled[j]:
                plane = pi_ + u * (dl / 2.0)
            else:
                if area[j] < 45.0 and rect_poly.contains(Point(cx[j], cy[j])):
                    continue                              # an outbuilding inside the compound
                plane = pi_ + u * max(dl - 0.4, 0.0)
            poly = clip_half(poly, plane, u)
            if len(poly) < 3:
                break
        if len(poly) < 3:
            stats["clipped_away"] += 1
            continue
        plots[root].append((i, poly, (float(p[0]), float(p[1])), (float(n[0]), float(n[1])), float(dg), float((xb0 + xb1) / 2.0), (xb0, xb1)))

    walls, gates = [], []
    bpoly_tree = G["poly_tree"]
    prio = []
    for root, members in plots.items():
        shapes = [Polygon(m[1]).buffer(0) for m in members]
        u = unary_union(shapes)
        geoms = [g for g in getattr(u, "geoms", [u]) if g.geom_type == "Polygon" and g.area >= 20.0]
        if not geoms:
            continue
        main = max(members, key=lambda m: area[m[0]])
        bi = main[0]
        for plot in geoms:
            plot = plot.simplify(0.12)
            line = LineString(plot.exterior.coords)
            near = bpoly_tree.query(plot.buffer(1.0), predicate="intersects")
            if len(near):
                line = line.difference(unary_union([polys[int(b)].buffer(0.3) for b in near]))
            for pc in pieces(line):
                if pc.length >= 1.2:
                    prio.append((int(key[bi]), bi, pc, main))
            stats["plots"] += 1
    # a wall that coincides with an earlier one of another compound (the shared side of two plots) is dropped
    prio.sort(key=lambda t: (t[0], t[1]))
    final = []
    if prio:
        tree2 = shapely.STRtree([t[2] for t in prio])
        for idx, (_, bi, pc, main) in enumerate(prio):
            hits = [h for h in tree2.query(pc.buffer(0.3), predicate="intersects") if h < idx and prio[h][1] != bi]
            g = pc.difference(unary_union([prio[h][2].buffer(0.3) for h in hits])) if hits else pc
            for part in pieces(g):
                if part.length >= 1.2:
                    final.append(((0, bi, part, main), part))
    by_owner: dict[int, list[LineString]] = defaultdict(list)
    spec_of: dict[int, tuple] = {}
    for (kk, bi, _, main), pc in final:
        by_owner[bi].append(pc)
        spec_of[bi] = main
    for bi, lines in by_owner.items():
        code = int(typ[bi])
        prob, _, _, h, mat = SPEC_BY_CODE[code]
        main = spec_of[bi]
        for pc in lines:
            walls.append({"xy": np.asarray(pc.coords), "mat": MAT[mat], "h": int(round(h * 10)), "typ": code, "ctx": int(ctx[bi]),
                          "pal": int(G["pal"][bi]), "src": 0, "owner": bi})
        # gate near the front of the main building
        p, n, dg, xmid = main[2], main[3], main[4], main[5]
        d = (-n[1], n[0])
        target = Point(p[0] + d[0] * xmid + n[0] * max(dg - STREET_SETBACK, 0.0), p[1] + d[1] * xmid + n[1] * max(dg - STREET_SETBACK, 0.0))
        best = None
        for wi in range(len(walls) - len(lines), len(walls)):
            ls = LineString(walls[wi]["xy"])
            dd = ls.distance(target)
            if dd < 3.0 and (best is None or dd < best[0]):
                best = (dd, wi, ls)
        if best is None:
            continue
        _, wi, ls = best
        along = ls.project(target)
        gw = 3.4 if area[bi] >= 220 else 2.6
        gw = min(gw, ls.length - 1.0)
        if gw < 1.1:
            continue
        c0 = min(max(along, gw / 2 + 0.5), ls.length - gw / 2 - 0.5)
        g0, g1 = c0 - gw / 2, c0 + gw / 2
        gp = ls.interpolate(c0)
        ga, gb = ls.interpolate(max(c0 - 0.3, 0.0)), ls.interpolate(min(c0 + 0.3, ls.length))
        head = math.atan2(gb.y - ga.y, gb.x - ga.x)
        w = walls[wi]
        parts = [substring(ls, 0.0, g0), substring(ls, g1, ls.length)]
        walls[wi] = None
        for part in parts:
            if part.geom_type == "LineString" and part.length >= 0.6:
                walls.append({**w, "xy": np.asarray(part.coords)})
        gates.append({"x": gp.x, "y": gp.y, "head": head, "w": gw, "typ": int(typ[bi]), "ctx": int(ctx[bi]), "pal": int(G["pal"][bi]), "src": 0})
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
        roads = pickle.load(f)["chunks"]
    with open(STAGE / "overview.pkl", "rb") as f:
        ov = pickle.load(f)
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    n = len(B)
    bbox = os.environ.get("PLOTS_BBOX")
    bb = [float(v) for v in bbox.split(",")] if bbox else None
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
        walled &= (cx >= bb[0]) & (cx <= bb[2]) & (cy >= bb[1]) & (cy <= bb[3])
    print(f"  {int(walled.sum()):,} of {n:,} buildings get a compound wall in {time.time() - t0:.0f} s", file=sys.stderr)

    street = []
    for ck, tl in roads.items():
        for kind in ("surfaces", "sidewalks", "shoulders"):
            street += [g for g, _ in tl[kind] if g is not None and not g.is_empty]
    street_polys = np.array(street, dtype=object)
    G.update(polys=polys, ringq=[quantised_outer(p) for p in polys], typ=typ, ctx=ctx, key=key, area=area, cx=cx, cy=cy, walled=walled, pal=pal,
             street_polys=street_polys, street_tree=shapely.STRtree(street_polys), poly_tree=shapely.STRtree(polys),
             tree=cKDTree(np.column_stack((cx, cy))))
    tx = np.floor((cx - DETAIL[0]) / PACK).astype(int); ty = np.floor((cy - DETAIL[1]) / PACK).astype(int)
    tiles = defaultdict(list)
    for i in np.flatnonzero(walled):
        tiles[(int(tx[i]), int(ty[i]))].append(i)
    G["tile_ids"] = {t: np.array(v, np.int64) for t, v in tiles.items()}
    print(f"  {len(tiles)} tiles, {len(street_polys):,} street polygons at {time.time() - t0:.0f} s", file=sys.stderr)

    workers = max(1, min(9, (os.cpu_count() or 4) - 1))
    out = {"walls": [], "gates": []}
    stats = Counter()
    with get_context("fork").Pool(workers) as pool:
        for r in pool.imap_unordered(do_tile, sorted(tiles, key=lambda t: -len(tiles[t]))):
            out["walls"] += r["walls"]
            out["gates"] += r["gates"]
            stats.update(r["stats"])
    print(f"  generated: {stats['plots']:,} compounds, {len(out['walls']):,} wall lines ({stats['wall_m'] / 1000:.1f} km), {stats['gates']:,} gates, "
          f"{stats['no_street']:,} without a street, {stats['clipped_away']:,} clipped away at {time.time() - t0:.0f} s", file=sys.stderr)

    # ---------------------------------------------------------------- mapped walls and gates win
    mapped = []
    for r in ov["lines"]["barrier"]:
        t = r.get("tags", {})
        b = t.get("barrier")
        if b not in ("wall", "fence", "retaining_wall"):
            continue
        h = parse_length(t.get("height")) or (2.0 if b != "fence" else 1.8)
        mat = MAT["render"] if b == "wall" else MAT["sheet"] if b == "fence" else MAT["block"]
        mapped.append({"xy": np.asarray(r["xy"]), "mat": mat, "h": int(round(min(h, 6.0) * 10)), "typ": TYP["compound"], "ctx": CTX["planned"],
                       "pal": int(hash_arr(np.array([r["id"] & 0xFFFFFFFF], np.uint32), 55)[0] * 16) % 16, "src": 1, "owner": -1})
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
        if t.get("barrier") == "gate" and DETAIL[0] <= x < DETAIL[2] and DETAIL[1] <= y < DETAIL[3]:
            mg.append({"x": x, "y": y, "head": 0.0, "w": 3.0, "typ": TYP["compound"], "ctx": CTX["planned"], "pal": 0, "src": 1})
    out["gates"] += mg
    out["stats"] = {"plots": int(stats["plots"]), "generated_lines": int(len(out["walls"]) - len(mapped)), "generated_km": round(stats["wall_m"] / 1000, 1),
                    "mapped_lines": len(mapped), "mapped_km": round(sum(LineString(w["xy"]).length for w in mapped) / 1000, 1),
                    "gates": int(stats["gates"]), "mapped_gates": len(mg), "walled_buildings": int(walled.sum()), "buildings": n}
    dst = STAGE / ("walls_debug.pkl" if bb else "walls.pkl")
    tmp = dst.with_suffix(".tmp")
    with open(tmp, "wb") as f:
        pickle.dump(out, f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.replace(dst)
    print(f"plots: {out['stats']} in {time.time() - t0:.0f} s -> {dst.name}", file=sys.stderr)


if __name__ == "__main__":
    run()
