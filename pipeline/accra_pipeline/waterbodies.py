"""Stage: water bodies -> public/data/v1/water.json

All the inland water the game paints (ground.py: the water class that is not the sea, the sea taken as ground.py took
it, before it painted the waterway lines) in pieces the editor's City water (src/editor/modules/water.tsx) makes rows
of, so hiding the group hides all of it. In local metres (x east, y north) like everything else, outlines and lines
simplified to SIMPLIFY m:

  bodies  terrain.py hydro's bodies (the OSM water areas the ground is flattened under), a row each, with their level
          (the shore's: the surface is 0.3 m under it): `ring` the OSM polygon's largest part, its outer ring, and
          `more` its further parts that hold a water cell, largest first (a body of one part has no `more`)
  extra   the rest in a few rows: each of the NAMED named rivers, canals and streams with the most water, then the
          other rivers and canals as one and the other streams as one (the OSM waterway lines ground.py paints at
          WIDTH, less what lies inside a body, whose water that is, as `lines`: each `level` and `level1` the
          water's surface at its two ends, running downhill: a
          body's there, the sea's, or the ground's), then every other piece of water (ponds, water only the satellite
          saw, OSM areas too small for hydro, a body's edge beyond its outline) as one "Ponds and small water"
          (`rings`, each `level` as a body's: the body's beside it, else the median ground under it + 0.3).
          `cells`: the water cells (10 m) it covers.

Every inland water cell is within a cell of a ring or of a line's painted width; the run counts the ones that are not
(0 is the aim). The editor reads it when it opens; the game reads `bodies` once the city is flyable, for their
surfaces where gpuocean does not draw (src/render/water/inlandSurface.ts). Not needed to fly.

  cd pipeline && PYTHONPATH=. uv run python -m accra_pipeline.waterbodies
"""
from __future__ import annotations

import json
import os
import pickle
import re
import sys
import time

import numpy as np
import shapely
from rasterio.features import rasterize, shapes
from rasterio.transform import from_origin
from scipy import ndimage

from .fetch import CACHE
from .frame import DETAIL
from .ground import RES, WATER
from .terrain import DETAIL_RES, grid_transform

STAGE = CACHE / "stage"
SIMPLIFY = 1.5
# the widths ground.py paints the waterway lines at (its run's ww_w)
WIDTH = {"river": 14.0, "canal": 10.0, "stream": 5.0}
# named waterways with a row of their own, the most water first (the rest join "Other rivers and canals" or "Streams")
NAMED = 10
# and only with this many water cells of its own (the Odaw is a mapped river area, hydro's, all but its mouth)
NAMED_CELLS = 50


def _polygons(g) -> list:
    """every polygon in a geometry, largest first (make_valid can put a multipolygon inside a collection)"""
    if g.geom_type == "Polygon":
        return [g]
    return sorted((p for q in getattr(g, "geoms", []) for p in _polygons(q)), key=lambda p: -p.area)


def _ring(p) -> list:
    """a polygon's outer ring, simplified to SIMPLIFY m, to 0.1 m"""
    p = p.simplify(SIMPLIFY, preserve_topology=True)
    return [[round(x, 1), round(y, 1)] for x, y in list(p.exterior.coords)[:-1]]


def _pts(line) -> list:
    """a line's points, simplified to SIMPLIFY m, to 0.1 m, none repeated"""
    out = []
    for x, y in line.simplify(SIMPLIFY, preserve_topology=True).coords:
        q = [round(x, 1), round(y, 1)]
        if not out or q != out[-1]:
            out.append(q)
    return out


def _window(geoms: list, shape) -> tuple | None:
    """the ground cells whose centres the geometries cover, over their bounds only: (rows, columns) slices and the mask
    there, or None when they miss the grid"""
    h, w = shape
    x0, y0, x1, y1 = shapely.total_bounds(geoms)
    i0, j0 = max(0, int((x0 - DETAIL[0]) // RES)), max(0, int((DETAIL[3] - y1) // RES))
    i1, j1 = min(w, int((x1 - DETAIL[0]) // RES) + 1), min(h, int((DETAIL[3] - y0) // RES) + 1)
    if i1 <= i0 or j1 <= j0:
        return None
    tf = from_origin(DETAIL[0] + i0 * RES, DETAIL[3] - j0 * RES, RES, RES)
    m = rasterize(((g, 1) for g in geoms), out_shape=(j1 - j0, i1 - i0), transform=tf, fill=0, dtype="uint8").astype(bool)
    return (slice(j0, j1), slice(i0, i1)), m


def _count(geoms: list, wet: np.ndarray) -> int:
    """the wet cells whose centres the geometries cover"""
    win = _window(geoms, wet.shape) if geoms else None
    return int((wet[win[0]] & win[1]).sum()) if win else 0


def _south(m: np.ndarray) -> np.ndarray:
    """the cells of `m` joined to the grid's southern edge"""
    lab, _ = ndimage.label(m)
    south = np.unique(lab[-1, :])
    return np.isin(lab, south[south > 0])


def _covered(rings: list, lines: list, shape) -> np.ndarray:
    """the cells within a cell of a ring, or of a line's painted width: what the file accounts for"""
    gs = [shapely.make_valid(shapely.Polygon(r)).buffer(RES) for r in rings if len(r) >= 3]
    gs += [shapely.LineString(l["pts"]).buffer(l["width"] / 2 + RES, quad_segs=2) for l in lines]
    if not gs:
        return np.zeros(shape, bool)
    return rasterize(((g, 1) for g in gs), out_shape=shape, transform=grid_transform(DETAIL, RES), fill=0,
                     dtype="uint8").astype(bool)


def run(out=None) -> None:
    """into `out` (pack's OUT: public/data/v1 unless it writes elsewhere)"""
    if out is None:
        from .pack import OUT as out
    t0 = time.time()
    dst = out / "water.json"
    size0 = dst.stat().st_size if dst.exists() else 0
    terr = np.load(STAGE / "terrain.npz")
    bodies = json.loads(str(terr["water"]))
    dtm = terr["dtm"]
    assert float(terr["detail_res"]) == DETAIL_RES and dtm.shape == (round((DETAIL[3] - DETAIL[1]) / DETAIL_RES),
                                                                     round((DETAIL[2] - DETAIL[0]) / DETAIL_RES))
    gr = np.load(STAGE / "ground.npz")
    assert float(gr["res"]) == RES and tuple(gr["bounds"]) == DETAIL
    water = (gr["ground"] & 15) == WATER
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    geo = {key: g for key, _t, g in osm["areas"]}
    # (the storm drains laid by hand are not water: their areas are no bodies, and the lines through them are cut out)
    from . import stormdrains
    drained = shapely.union_all(stormdrains.lying(osm)).buffer(10.0)
    bodies = [b for b in bodies if b["osm"] not in stormdrains.area_keys()]
    # the waterway lines as ground.py paints them
    paint = [(t.get("name"), t["waterway"], shapely.LineString(xy)) for kind, _id, t, xy, _ids in osm["lines"]
             if kind == "waterway" and t.get("waterway") in WIDTH and len(xy) >= 2]
    painted = rasterize(((l.buffer(WIDTH[k] / 2, quad_segs=2), 1) for _n, k, l in paint), out_shape=water.shape,
                        transform=grid_transform(DETAIL, RES), fill=0, dtype="uint8").astype(bool)
    # the sea as ground.py took it: the water joined to the southern edge, before it painted the lines (the Densu runs
    # into the sea, and with its line the Weija reservoir would join it): the water without the lines' cells, with
    # those back that lie in the sea (2 cells of it, so a line across it does not cut a piece off); the rest is inland
    sea = _south(water & ~painted)
    sea = _south((water & ~painted) | (water & painted & ndimage.binary_dilation(sea, iterations=2)))
    inland = water & ~sea
    del water, painted

    # ---------------------------------------------------------------- hydro's bodies, each with its further parts
    found, missing, laid = [], 0, []
    for b in bodies:
        g = geo.get(b["osm"])
        if g is None or g.is_empty:
            missing += 1
            continue
        g = shapely.make_valid(g)
        laid.append((g, b["level"]))
        parts = _polygons(g)
        if not parts:
            missing += 1
            continue
        ring = _ring(parts[0])
        if len(ring) < 3:
            continue
        more = [r for r in (_ring(p) for p in parts[1:] if _count([p], inland)) if len(r) >= 3]
        found.append({**b, "ring": ring, **({"more": more} if more else {})})

    # ---------------------------------------------------------------- the waterway lines
    h, w = inland.shape
    tree = shapely.STRtree([g for g, _l in laid])

    def body_at(g) -> float | None:
        """the level of the body over a geometry (the last, as terrain.py inland_depth takes it), else of the last one
        within a DTM cell of it, whose bed that cell may be; None: no body"""
        for pred in ("intersects", "dwithin"):
            hit = tree.query(g, predicate=pred, **({"distance": DETAIL_RES} if pred == "dwithin" else {}))
            if len(hit):
                return laid[int(hit.max())][1]
        return None

    def surface(x: float, y: float) -> float:
        """the water's surface at a point: its body's, the sea's, or the ground's (the DTM cell hydro lowered the rivers
        in)"""
        lv = body_at(shapely.Point(x, y))
        if lv is not None:
            return lv - 0.3
        i, j = min(max(int((x - DETAIL[0]) / RES), 0), w - 1), min(max(int((DETAIL[3] - y) / RES), 0), h - 1)
        if sea[j, i]:
            return 0.0
        i = min(max(int((x - DETAIL[0]) / DETAIL_RES), 0), dtm.shape[1] - 1)
        j = min(max(int((DETAIL[3] - y) / DETAIL_RES), 0), dtm.shape[0] - 1)
        return float(dtm[j, i])

    # the ways ground.py paints, clipped to the detail domain and out of hydro's bodies (a river mapped through a lake,
    # the Densu through the Weija reservoir, is the lake's water there: each cell one row's, so hiding the river leaves
    # the lake whole), and only those that painted a water cell (the rest lie in the sea): (name, kind, line, its cells)
    dom = shapely.box(*DETAIL)
    lakes = shapely.union_all([g for g, _l in laid])
    ways, at_sea, in_lakes = [], 0, 0
    for name, k, line in paint:
        line = line.intersection(dom)
        if line.is_empty or line.length == 0:
            continue
        line = line.difference(lakes).difference(drained)
        if line.is_empty or line.length == 0:
            in_lakes += 1
            continue
        c = _count([line.buffer(WIDTH[k] / 2, quad_segs=2)], inland)
        if c:
            ways.append((name, k, line, c))
        else:
            at_sea += 1
    named = {}
    for wy in ways:
        if wy[0]:
            named.setdefault(wy[0], []).append(wy)
    top = [n for n in sorted(named, key=lambda n: (-sum(wy[3] for wy in named[n]), n))[:NAMED] if sum(wy[3] for wy in named[n]) >= NAMED_CELLS]
    groups, slugs = [], set()
    for n in top:
        cells = {}
        for _n, k, _l, c in named[n]:
            cells[k] = cells.get(k, 0) + c
        slug = re.sub(r"[^a-z0-9]+", "-", n.lower()).strip("-") or "unnamed"
        while slug in slugs:
            slug += "-2"
        slugs.add(slug)
        groups.append((f"ww:{slug}", n, max(cells, key=lambda k: (cells[k], WIDTH[k])), named[n]))
    rest = [wy for wy in ways if wy[0] not in top]
    groups += [("ww:other", "Other rivers and canals", "river", [wy for wy in rest if wy[1] != "stream"]),
               ("ww:streams", "Streams", "stream", [wy for wy in rest if wy[1] == "stream"])]

    extra, dropped = [], 0
    for key, name, kind, ws in groups:
        if not ws:
            continue
        lines, longest = [], None
        for width in sorted({WIDTH[k] for _n, k, _l, _c in ws}, reverse=True):
            segs = [p for _n, k, l, _c in ws if WIDTH[k] == width for p in shapely.get_parts(l)
                    if p.geom_type == "LineString" and p.length > 0]
            # joined where they meet end to end, as few polylines as that allows
            for p in sorted(shapely.get_parts(shapely.line_merge(shapely.MultiLineString(segs))), key=lambda q: -q.length):
                pts = _pts(p)
                if len(pts) < 2:
                    dropped += 1
                    continue
                a, b = surface(*pts[0]), surface(*pts[-1])
                if a < b:
                    pts.reverse()
                    a, b = b, a
                lines.append({"pts": pts, "width": width, "level": round(a, 2), "level1": round(b, 2)})
                if longest is None or p.length > longest.length:
                    longest = p
        if not lines:
            continue
        c = longest.interpolate(0.5, normalized=True)
        foot = [l.buffer(WIDTH[k] / 2, quad_segs=2) for _n, k, l, _c in ws]
        extra.append({"osm": key, "name": name, "kind": kind, "lines": lines, "x": round(c.x, 1), "y": round(c.y, 1),
                      "cells": _count(foot, inland)})

    # ---------------------------------------------------------------- every other piece of water, as one row
    all_lines = [l for e in extra for l in e["lines"]]
    body_rings = [r for b in found for r in [b["ring"], *b.get("more", [])]]
    left = inland & ~_covered(body_rings, all_lines, inland.shape)
    lab, n = ndimage.label(left, structure=np.ones((3, 3), bool))
    ponds = []
    for k, sl in enumerate(ndimage.find_objects(lab), 1):
        m = lab[sl] == k
        tf = from_origin(DETAIL[0] + sl[1].start * RES, DETAIL[3] - sl[0].start * RES, RES, RES)
        # its outline along the cells' edges (one shape when the cells touch only at a corner too)
        polys = [shapely.geometry.shape(s) for s, v in shapes(m.astype(np.uint8), mask=m, connectivity=8, transform=tf) if v == 1]
        p = shapely.Polygon(max(polys, key=lambda q: q.area).exterior)
        ring = _ring(p)
        if len(ring) < 3:
            ring = [[round(x, 1), round(y, 1)] for x, y in list(p.exterior.coords)[:-1]]
        # its level: a body's beside it (the ground there may be that body's bed), else the median ground under it + 0.3,
        # its surface not under the sea's (beside the sea a DTM cell can be the sea bed)
        lv = body_at(p)
        if lv is None:
            jj, ii = np.nonzero(m)
            di = np.clip(((ii + sl[1].start + 0.5) * RES / DETAIL_RES).astype(int), 0, dtm.shape[1] - 1)
            dj = np.clip(((jj + sl[0].start + 0.5) * RES / DETAIL_RES).astype(int), 0, dtm.shape[0] - 1)
            lv = max(float(np.median(dtm[dj, di])), 0.0) + 0.3
        ponds.append((int(m.sum()), p, {"pts": ring, "level": round(lv, 2)}))
    del lab
    if ponds:
        ponds.sort(key=lambda q: -q[0])
        c = ponds[0][1].representative_point()
        extra.append({"osm": "wc:ponds", "name": "Ponds and small water", "kind": "pond", "rings": [r for _c, _p, r in ponds],
                      "x": round(c.x, 1), "y": round(c.y, 1), "cells": sum(q[0] for q in ponds)})

    tmp = dst.with_suffix(".json.tmp")
    tmp.write_text(json.dumps({"bodies": found, "extra": extra}, separators=(",", ":")))
    os.replace(tmp, dst)

    # ---------------------------------------------------------------- what the file accounts for
    pond_rings = [r["pts"] for e in extra for r in e.get("rings", [])]
    miss = inland & ~_covered(body_rings + pond_rings, all_lines, inland.shape)
    pts = sum(len(r) for r in body_rings + pond_rings) + sum(len(l["pts"]) for l in all_lines)
    print(f"water bodies: {len(found)} with outlines ({len(body_rings) - len(found)} further parts on "
          f"{sum(1 for b in found if 'more' in b)} of them), {missing} without; {len(extra)} rows of other water:",
          file=sys.stderr)
    for e in extra:
        pieces = e.get("lines", e.get("rings", []))
        print(f"  {e['osm']:24s} {e['name']:26s} {e['kind']:6s} {len(pieces):4d} pieces {sum(len(q['pts']) for q in pieces):6d} "
              f"points {e['cells']:6d} cells", file=sys.stderr)
    print(f"  {len(ways)} waterways in {len(all_lines)} lines ({at_sea} in the sea and {in_lakes} inside lakes left out, {dropped} under 0.1 m), "
          f"{len(ponds)} pieces of other water", file=sys.stderr)
    print(f"water: {int(inland.sum())} inland water cells, {int(miss.sum())} not within a cell of a ring or a line; "
          f"{pts} points, {size0 / 1e3:.0f} -> {dst.stat().st_size / 1e3:.0f} KB in {time.time() - t0:.0f} s -> {dst}",
          file=sys.stderr)


if __name__ == "__main__":
    run()
