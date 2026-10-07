"""Stage 3: building footprints -> cache/stage/buildings.pkl

OSM footprints (ways + multipolygons) are cleaned; building:part outlines replace the parent's mass; Open Buildings v3
fills gaps where OSM has no footprint. Heights are resolved later (heights.py) because they need the 2.5D raster.
"""
from __future__ import annotations

import pickle
import sys
import time
from collections import Counter

import duckdb
import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
from shapely.validation import make_valid

from .common import (BTYPE, BUILDING_TAG_TYPE, AMENITY_TYPE, MATERIAL, ROOF_MATERIAL, ROOF_SHAPE, fnv1a32, first,
                     parse_colour, parse_length, parse_levels)
from .fetch import CACHE
from .frame import DETAIL, _fwd

STAGE = CACHE / "stage"

OSM_MIN_AREA = 4.0        # mapped kiosks are ~4 m2
OB_MIN_AREA = 8.0
OB_MIN_CONF = 0.75        # reference pipeline default; 0.70 adds ~146k small, lower-precision detections in the old box
OB_MAX_OVERLAP = 0.20     # drop an OB polygon if it overlaps OSM by more than this share of either footprint
SIMPLIFY = 0.05

SRC_WAY, SRC_REL, SRC_OB, SRC_PART = 0, 1, 2, 3


def polygons(geom):
    """Valid, CCW-oriented, simplified polygons of a (Multi)Polygon."""
    if geom is None or geom.is_empty:
        return []
    if not geom.is_valid:
        geom = make_valid(geom)
    out = []
    for g in getattr(geom, "geoms", [geom]):
        if g.geom_type == "Polygon":
            p = g.simplify(SIMPLIFY, preserve_topology=True)
            if p.geom_type == "Polygon" and not p.is_empty and p.is_valid:
                out.append(orient(p, 1.0))
        elif g.geom_type in ("MultiPolygon", "GeometryCollection"):
            out.extend(polygons(g))
    return out


def btype(tags: dict) -> int:
    b = (tags.get("building") or tags.get("building:part") or "yes").lower()
    name = BUILDING_TAG_TYPE.get(b)
    if name is None:
        am = tags.get("amenity")
        if am == "place_of_worship":
            rel = (tags.get("religion") or "").lower()
            name = "mosque" if rel == "muslim" else "church"
        elif am in AMENITY_TYPE and AMENITY_TYPE[am]:
            name = AMENITY_TYPE[am]
        elif tags.get("shop"):
            name = "retail"
        elif tags.get("office"):
            name = "office"
        elif tags.get("tourism") == "hotel":
            name = "hotel"
    return BTYPE.get(name or "unknown", 0)


def attrs(tags: dict) -> dict:
    return {
        "type": btype(tags),
        "height": parse_length(tags.get("height") or tags.get("building:height")),
        "min_height": parse_length(tags.get("min_height")),
        "levels": parse_levels(tags.get("building:levels")),
        "min_level": parse_levels(tags.get("building:min_level")),
        "roof_levels": parse_levels(tags.get("roof:levels")),
        "roof_height": parse_length(tags.get("roof:height")),
        "roof_shape": ROOF_SHAPE.get(first(tags.get("roof:shape")) or "", 0),
        "roof_colour": parse_colour(tags.get("roof:colour")),
        "colour": parse_colour(tags.get("building:colour")),
        "material": MATERIAL.get(first(tags.get("building:material")) or "", 0),
        "roof_material": ROOF_MATERIAL.get(first(tags.get("roof:material")) or "", 0),
        "name": tags.get("name"),
    }


def run() -> None:
    t0 = time.time()
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    stats = Counter()
    recs = []   # dicts: key, src, poly (shapely Polygon, local), attrs

    # building:part outlines replace the parent's mass (Simple 3D Buildings)
    parts = []
    for key, tags, geom in osm["parts"]:
        for p in polygons(geom):
            if p.area >= 1.0:
                parts.append((key, tags, p))
    part_tree = shapely.STRtree([p for _, _, p in parts]) if parts else None

    osm_polys = []
    for key, tags, geom in osm["buildings"]:
        src = SRC_WAY if key[0] == "w" else SRC_REL
        oid = int(key[1:])
        ps = polygons(geom)
        if not ps:
            stats["osm_invalid"] += 1
            continue
        a = attrs(tags)
        covered = False
        if part_tree is not None:
            whole = ps[0] if len(ps) == 1 else shapely.union_all(ps)
            hits = part_tree.query(whole, predicate="intersects")
            if len(hits):
                inter = sum(whole.intersection(parts[i][2]).area for i in hits)
                covered = inter > 0.5 * whole.area
        if covered:
            stats["osm_replaced_by_parts"] += 1
            osm_polys.extend(ps)          # still blocks Open Buildings duplicates
            continue
        for p in ps:
            if p.area < OSM_MIN_AREA:
                stats["osm_too_small"] += 1
                continue
            osm_polys.append(p)
            recs.append({"key": oid, "src": src, "poly": p, **a})
    for key, tags, p in parts:
        recs.append({"key": int(key[1:]), "src": SRC_PART, "poly": p, **attrs(tags)})
        osm_polys.append(p)
    stats["osm_buildings"] = sum(1 for r in recs if r["src"] in (SRC_WAY, SRC_REL))
    stats["osm_parts"] = len(parts)
    print(f"  osm footprints: {stats['osm_buildings']} (+{len(parts)} parts) in {time.time() - t0:.0f} s", file=sys.stderr)

    # ---------------------------------------------------------------- Open Buildings gap-fill
    con = duckdb.connect()
    rows = con.execute(f"""SELECT geometry, confidence, area_in_meters, full_plus_code
                           FROM '{STAGE / 'openbuildings.parquet'}'
                           WHERE confidence >= {OB_MIN_CONF} AND area_in_meters >= {OB_MIN_AREA}""").fetchnumpy()
    ob = shapely.from_wkt(rows["geometry"])
    ob = shapely.transform(ob, lambda c: np.column_stack(_fwd.transform(c[:, 0], c[:, 1])))
    stats["ob_candidates"] = len(ob)
    tree = shapely.STRtree(osm_polys)
    pairs = tree.query(ob, predicate="intersects")           # (2, k): ob index, osm index
    drop = np.zeros(len(ob), bool)
    if pairs.shape[1]:
        osm_arr = np.empty(len(osm_polys), dtype=object)
        osm_arr[:] = osm_polys
        a, b = ob[pairs[0]], osm_arr[pairs[1]]
        inter = shapely.area(shapely.intersection(a, b))
        ratio = np.maximum(inter / shapely.area(a), inter / shapely.area(b))
        bad = pairs[0][ratio > OB_MAX_OVERLAP]
        drop[bad] = True
    stats["ob_overlapping_osm"] = int(drop.sum())
    conf = rows["confidence"]
    codes = rows["full_plus_code"]
    for i in np.flatnonzero(~drop):
        for p in polygons(ob[i]):
            if p.area < OB_MIN_AREA:
                continue
            recs.append({"key": fnv1a32(str(codes[i])), "src": SRC_OB, "poly": p, "conf": float(conf[i]),
                         **attrs({})})
    stats["ob_added"] = sum(1 for r in recs if r["src"] == SRC_OB)
    print(f"  open buildings: {stats['ob_candidates']} candidates, {stats['ob_overlapping_osm']} overlap OSM, "
          f"{stats['ob_added']} added", file=sys.stderr)

    # ---------------------------------------------------------------- keep the detail domain, by centroid
    kept = []
    for r in recs:
        c = r["poly"].centroid
        if DETAIL[0] <= c.x < DETAIL[2] and DETAIL[1] <= c.y < DETAIL[3]:
            r["cx"], r["cy"] = c.x, c.y
            kept.append(r)
    stats["outside_domain"] = len(recs) - len(kept)
    stats["total"] = len(kept)
    with open(STAGE / "buildings.pkl", "wb") as f:
        pickle.dump({"buildings": kept, "stats": dict(stats)}, f, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"buildings: {len(kept)} in the detail domain ({dict(stats)}) in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
