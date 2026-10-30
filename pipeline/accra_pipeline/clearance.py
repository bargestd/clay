"""Roads against the buildings beside them (called from roads.py; Kobina, 14 Oct 2026: "some have a full building in
the middle or a part of the road; some buildings have extruded onto roads").

Nothing in the pipeline had ever tested a footprint against a road. A road here is a line from OSM with a width that is
mostly a guess (a default by class, or lanes found on imagery); a footprint is traced by hand (OSM) or by a model from a
satellite picture (Open Buildings, a metre or two out, and it takes lorries, bridges and market sheds for buildings).
So each gives way where it is the weaker evidence:

  fit_ways     a minor road whose width nobody mapped runs between the buildings that line it: where they stand closer
               than its default width for a fifth of its length or more, it is that narrow (down to FLOOR)
  clear        what still stands on a carriageway after that: a footprint mostly on the road (or with its middle on
               it) goes, unless it is a roof over the road (a filling-station canopy, a toll plaza, a gatehouse) or
               somebody built it by hand; one that reaches onto the road is cut back to the road's edge and kept
               while enough of it is left. Open Buildings shapes under an elevated deck are the deck. The other way
               round for a big building on a minor road of unmapped width (a service way drawn through a mall, a
               market hall, a factory): the building stays and the road stops at its walls. For an Open Buildings
               shape only where a service road or track leads into it and ends there (Kobina, 29 Oct 2026: "there are
               so many buildings in roads"): one that a street runs through or along is the model tracing the road,
               the stalls on it or a car park, so it is cut back like any other and goes when slivers are all it
               leaves.
  -> cache/stage/clear.pkl  {"buildings": {uid: False (dropped) | Polygon (cut back)}, "stats": {...}}, by `uid(b)`: a
     building's key alone is not one (an Open Buildings key can be an OSM way id, a multipolygon's parts share theirs)
     pack.py and the audit (tools/roads/audit.py) apply it; `apply()` here does it for any other reader.
Buildings Kobina moved or hid in the editor (public/edits/world.json) are left as they are, as authored ones are.

Sidewalks, drains and footpaths give way to every building that is left (roads.py _tiles): where one of them is, was
always a guess.
"""
from __future__ import annotations

import json
import pickle
import re
from collections import Counter
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Point, Polygon
from shapely.geometry.polygon import orient

from .fetch import CACHE

STAGE = CACHE / "stage"
ROOT = CACHE.parent.parent

# minor classes whose width is fitted (roads.py CLS): unclassified, residential, living street, service, track
FIT_CLS = {10: 4.2, 11: 3.4, 12: 3.0, 13: 2.8, 14: 2.6}          # -> the narrowest it may become (m)
FIT_SHARE = 0.2            # the share of a road's length that must be pinched before it narrows
FIT_GAP = 0.3              # kept between the road's edge and the buildings it was fitted to
EDGE = 0.3                 # a footprint is cut back to this far from the carriageway
KEEP_SHARE, KEEP_AREA = 0.5, 9.0     # a cut footprint stays while this much of it is left
BIG = 120.0                # m2: a footprint this large is a building, not a kiosk, a lorry or a shed; a minor road gives way to it
BIG_SLIVER, BIG_SHARE = 25.0, 0.15   # ... rather than cut more than this off it
ROOF = 13                  # common.BTYPE["roof"]: canopies stand over roads
DECK_CLEAR = 3.0           # an Open Buildings shape under a deck this high is the deck
LEADS_IN = (13, 14)        # service roads and tracks: the only roads that may end inside an Open Buildings shape
THROUGH = 3.0              # metres of a street's centre line inside a shape before it runs through it
ALONG = 0.5                # ... or this share of the shape's long side: the street runs along it (the model traced the road)
OB_MIN_W = 3.0             # what is left of a big Open Buildings shape cut back must be this wide over most of it (a strip along
                           # the road is the road traced); a small one (a kiosk, a container shop) keeps the rule for all


def uid(b: dict) -> tuple:
    """What clear.pkl knows a building by: its key, whether it is an Open Buildings shape, and its middle as the stage
    has it (which clearing never moves). Its key alone is not unique: 129 Open Buildings keys are also OSM way ids and a
    multipolygon's parts share their relation's id, so a decision on one fell on the other too (29 Oct 2026: an OSM
    house in the west took the cut shape of an Open Buildings one 30 km east)."""
    return b["key"], b["src"] == 2, round(b["cx"], 1), round(b["cy"], 1)


def protected_keys() -> tuple[set, list]:
    """Buildings somebody authored (src/hero/areas), replaced with a model (landmarks.gen.ts) or moved or hid in the
    editor (world.json blocks[k].buildings, keyed as authored ones are): never touched.
    Returns (OSM keys as in the stage: way ids, relation ids), [(x, y) of Open Buildings ones]."""
    osm_keys, ob = set(), []
    files = list((ROOT / "src" / "hero" / "areas").glob("*.ts")) + [ROOT / "src" / "hero" / "landmarks.gen.ts"]
    for p in files:
        if not p.exists():
            continue
        s = p.read_text()
        for m in re.finditer(r"""['"]([wr])(\d+)(?:#\d+)?['"]""", s):
            osm_keys.add(int(m.group(2)))
        for m in re.finditer(r"""['"]ob@(-?[\d.]+),(-?[\d.]+)['"]""", s):
            ob.append((float(m.group(1)), float(m.group(2))))
    edits = ROOT / "public" / "edits" / "world.json"
    if edits.exists():
        for blk in json.loads(edits.read_text()).get("blocks", {}).values():
            for k in blk.get("buildings", {}):
                if m := re.fullmatch(r"[wr](\d+)(?:#\d+)?", k):
                    osm_keys.add(int(m.group(1)))
                elif m := re.fullmatch(r"ob@(-?[\d.]+),(-?[\d.]+)", k):
                    ob.append((float(m.group(1)), float(m.group(2))))
    return osm_keys, ob


def leads_in(p: Polygon, hit: list) -> bool:
    """Whether the streets in `hit` only lead into the shape and end there (a service road or a track into a shed),
    rather than running through it or along it."""
    env = np.asarray(shapely.oriented_envelope(p).exterior.coords)
    long_side = max(float(np.hypot(*(env[1] - env[0]))), float(np.hypot(*(env[2] - env[1]))))
    inner = p.buffer(-0.3, quad_segs=2)
    near = p.buffer(2.0, quad_segs=2)
    ends = 0
    for w in hit:
        ln = w["line"]
        inside = ln.intersection(inner).length
        if inside < 0.5:
            continue
        if w["cls"] not in LEADS_IN or inside >= ALONG * long_side:
            return False
        end_in = near.contains(Point(ln.coords[0])) or near.contains(Point(ln.coords[-1]))
        if inside >= THROUGH and not end_in:
            return False
        ends += end_in
    return ends > 0


def thin(g) -> bool:
    """A sliver: under OB_MIN_W across over a third of it."""
    return g.buffer(-OB_MIN_W / 2, quad_segs=2).buffer(OB_MIN_W / 2, quad_segs=2).intersection(g).area < 0.67 * g.area


def fit_ways(ways: list, bpolys: np.ndarray, btree, stats: Counter) -> None:
    """Narrow minor roads of unmapped width to the buildings that line them."""
    cand = [k for k, w in enumerate(ways) if w["cls"] in FIT_CLS and not w["bridge"] and not w["roundabout"]
            and not w.get("w_tag") and w["width"] > FIT_CLS[w["cls"]] + 0.1]
    pts, owner = [], []
    for k in cand:
        line = ways[k]["line"]
        L = line.length
        ds = np.arange(3.0, L - 3.0 + 1e-6, 5.0) if L >= 11.0 else np.array([L / 2])
        for p in shapely.line_interpolate_point(line, ds):
            pts.append(p); owner.append(k)
    if not pts:
        return
    pts = np.asarray(pts, dtype=object); owner = np.asarray(owner)
    reach = max(ways[k]["width"] for k in cand) / 2 + 0.5
    (pi, _bi), dist = btree.query_nearest(pts, max_distance=reach, return_distance=True, all_matches=False)
    free = np.full(len(pts), reach)
    free[pi] = dist
    order = np.argsort(owner, kind="stable")
    owner_s, free_s = owner[order], free[order]
    starts = np.r_[0, np.flatnonzero(np.diff(owner_s)) + 1, len(owner_s)]
    for a, b in zip(starts[:-1], starts[1:]):
        w = ways[int(owner_s[a])]
        hw, floor = w["width"] / 2, FIT_CLS[w["cls"]] / 2
        f = np.minimum(free_s[a:b], hw + 0.5)
        q = float(np.quantile(f, FIT_SHARE)) - FIT_GAP
        if q < hw - 0.1:
            new = max(floor, q)
            if new < hw - 0.1:
                stats["ways_fitted"] += 1
                stats["ways_fitted_to_floor"] += int(new == floor)
                stats["fitted_m"] += w["line"].length
                w["width0"] = w["width"]
                w["width"] = round(2 * new, 2)
                if w["width"] < 4.6:
                    w["lanes"] = 1


def clear(B: list, ground: list, bridges: list, paths: set, strong, stats: Counter, banks: list = ()) -> dict:
    """What to do with every footprint that stands on a carriageway: {key: False | Polygon}.
    `ground`: the roads on the ground with their polygons; `paths`: the classes that are not carriageways;
    `strong(w)`: the road's width is known (mapped, or a main road); `banks`: the ground a railway's embankments
    cover (railbridges.py), where nothing stands either."""
    osm_keys, ob_pts = protected_keys()
    polys = np.asarray([b["poly"] for b in B], dtype=object)
    src = np.asarray([b["src"] for b in B])
    prot = np.zeros(len(B), bool)
    for i, b in enumerate(B):
        if b["src"] != 2 and b["key"] in osm_keys:
            prot[i] = True
    btree = shapely.STRtree(polys)
    if ob_pts:
        (pi, bi) = btree.query_nearest(shapely.points(np.asarray(ob_pts)), max_distance=1.0, all_matches=False)
        prot[bi] = True
    out: dict = {}

    # ---- footprints with their middle on a railway's bank (an authored one stays)
    if banks:
        on, _ = shapely.STRtree(list(banks)).query(shapely.centroid(polys), predicate="intersects")
        for i in np.unique(on):
            if not prot[i]:
                out[uid(B[i])] = False
                stats["buildings_on_rail_banks"] += 1

    # ---- Open Buildings shapes that are a flyover or a footbridge seen from above
    decks = [(b["line"].buffer(b["width"] / 2 + 0.5, cap_style="flat"), float(np.max(b["e"]))) for b in bridges]
    decks = [d for d, e in decks if e >= DECK_CLEAR and not d.is_empty]
    if decks:
        cen = shapely.centroid(polys)
        dtree = shapely.STRtree(decks)
        ci, _ = dtree.query(cen, predicate="intersects")
        for i in np.unique(ci):
            if src[i] == 2 and not prot[i]:
                out[uid(B[i])] = False
                stats["buildings_under_decks"] += 1

    # ---- footprints on carriageways
    car = [w for w in ground if w["cls"] not in paths and not w["poly"].is_empty]
    cpolys = np.asarray([w["poly"] for w in car], dtype=object)
    ctree = shapely.STRtree(cpolys)
    bi, wi = ctree.query(polys, predicate="intersects")
    order = np.argsort(bi, kind="stable")
    bi, wi = bi[order], wi[order]
    starts = np.r_[0, np.flatnonzero(np.diff(bi)) + 1, len(bi)] if len(bi) else np.array([0])
    cases = []
    for a, e in zip(starts[:-1], starts[1:]):
        i = int(bi[a])
        b = B[i]
        if uid(b) in out:
            continue
        p = polys[i]
        hit = [car[int(j)] for j in wi[a:e]]
        U = shapely.union_all([w["poly"] for w in hit])
        on = p.intersection(U).area
        if on < 0.5:
            continue
        deep = p.intersection(U.buffer(-0.6, quad_segs=2)).area > 0.0
        inside = on >= 0.5 * p.area or (on >= 1.0 and U.contains(p.centroid))
        if not inside and not deep:
            continue
        is_strong = any(strong(w) for w in hit)
        kind = "osm" if b["src"] != 2 else "ob"
        grp = "main" if is_strong else "minor"
        if prot[i]:
            stats[f"clear_protected_{'in' if inside else 'on'}"] += 1
            continue
        if b.get("type") == ROOF or (b.get("min_height") or 0) >= 2.5:
            stats["clear_roofs_left"] += 1          # a canopy, or a part that starts above the road
            continue
        ob = b["src"] == 2
        gone = False
        if not inside or ob:                              # (what of an Open Buildings shape stands beside the road may be a shed)
            cut = p.difference(U.buffer(EDGE, quad_segs=2, join_style="mitre"))
            parts = [g for g in getattr(cut, "geoms", [cut]) if g.geom_type == "Polygon" and not g.is_empty]
            best = max(parts, key=lambda g: g.area) if parts else None
            if best is not None:
                best = best.buffer(-0.15, join_style="mitre").buffer(0.15, join_style="mitre")       # no slivers left along the cut
                if best.geom_type != "Polygon":
                    bp = [g for g in getattr(best, "geoms", []) if g.geom_type == "Polygon"]
                    best = max(bp, key=lambda g: g.area) if bp else None
            gone = best is None or best.is_empty or best.area < max(KEEP_AREA, KEEP_SHARE * p.area) or (ob and p.area >= BIG and thin(best))
        # (a big building would lose more than a sliver to a minor road: the road is what is out of place)
        loses = inside or gone or p.area - best.area > max(BIG_SLIVER, BIG_SHARE * p.area)
        if loses and not is_strong and p.area >= BIG:
            if not ob or leads_in(p, hit):
                # a big building with a minor road through it (or a service road into an Open Buildings shed): the
                # road stops at its walls
                for w in hit:
                    w.setdefault("cut_b", []).append(p)
                stats[f"clear_road_gives_way_{kind}"] += 1
                continue
            stats["clear_ob_road_kept"] += 1              # the road through or along it stays; the shape is cut or goes
        if inside and (not ob or gone):
            stats[f"clear_in_{kind}_{grp}"] += 1
            cases.append((b["key"], round(p.centroid.x, 1), round(p.centroid.y, 1), kind, grp, round(p.area), round(on)))
            out[uid(b)] = False
            continue
        if gone:
            stats[f"clear_on_dropped_{kind}_{grp}"] += 1
            out[uid(b)] = False
            continue
        best = orient(Polygon(best.exterior).simplify(0.05, preserve_topology=True), 1.0) if not best.interiors else orient(best.simplify(0.05, preserve_topology=True), 1.0)
        if not best.is_valid or best.is_empty:
            stats[f"clear_on_dropped_{kind}_{grp}"] += 1
            out[uid(b)] = False
            continue
        stats[f"clear_on_cut_{kind}_{grp}"] += 1
        out[uid(b)] = best
    for w in car:
        if "cut_b" in w:
            w["poly"] = shapely.make_valid(w["poly"].difference(shapely.union_all(w.pop("cut_b")).buffer(0.15, quad_segs=2)))
            stats["clear_roads_cut"] += 1
    stats["clear_dropped"] = sum(1 for v in out.values() if v is False)
    stats["clear_cut"] = sum(1 for v in out.values() if v is not False)
    with open(STAGE / "clear.pkl", "wb") as f:
        pickle.dump({"buildings": out, "stats": {k: v for k, v in stats.items() if k.startswith(("clear_", "buildings_under", "ways_fitted", "fitted_m"))},
                     "in": cases}, f, protocol=pickle.HIGHEST_PROTOCOL)
    return out


def apply(B: list) -> list:
    """The buildings with clear.pkl applied (the list unchanged when the roads stage has not written one)."""
    p = STAGE / "clear.pkl"
    if not p.exists():
        return B
    with open(p, "rb") as f:
        act = pickle.load(f)["buildings"]
    out = []
    for b in B:
        a = act.get(uid(b))
        if a is None:
            out.append(b)
        elif a is not False:
            out.append({**b, "poly": a})         # (its middle as it was: it stays in its chunk and pack)
    return out


def _debug(path: Path | None = None) -> None:        # uv run python -m accra_pipeline.clearance
    with open(STAGE / "clear.pkl", "rb") as f:
        d = pickle.load(f)
    print(d["stats"])
    for c in sorted(d["in"], key=lambda c: -c[5])[:40]:
        print(c)


if __name__ == "__main__":
    _debug()
