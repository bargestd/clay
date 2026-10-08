"""Stage 5c (M5): LOD2 blocks -> cache/stage/lod2.pkl

Beyond about 2 km the full building shells (about 50 vertices each) cost far more than they show. LOD2 replaces them with
merged blocks: per 500 m chunk the buildings are grouped by height bin (3 m), their footprints are grown by 1.2 m, unioned,
shrunk back (a morphological closing, which fills the gaps between neighbours and dissolves slivers), simplified to 1 m and
dropped under 30 m2. Each block carries its area-weighted mean height and the type, district and colour index of its largest
member, so the runtime can paint it like the buildings it replaces. Courtyards under 60 m2 are filled.

The runtime builds flat-roofed prisms from these (src/gen/lod2.ts) with vertex colours and no facade shader, and cross-fades
chunk by chunk with the full shells.
"""
from __future__ import annotations

import os
import pickle
import sys
import time
from collections import Counter, defaultdict
from multiprocessing import get_context

import numpy as np
import shapely
from shapely.geometry import Polygon

from .fetch import CACHE
from .frame import CHUNK, DETAIL

STAGE = CACHE / "stage"
HEIGHT_BIN = 3.0
MERGE = 1.2
SIMPLIFY = 1.0
MIN_AREA = 30.0
MIN_HOLE = 60.0
G: dict = {}


def polygons_of(g) -> list[Polygon]:
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]


def do_chunk(ck: tuple[int, int]) -> tuple[tuple[int, int], list[dict]]:
    ids = G["chunks"][ck]
    polys, height, area, typ, ctx, pal = G["polys"], G["height"], G["area"], G["typ"], G["ctx"], G["pal"]
    bins: dict[int, list[int]] = defaultdict(list)
    for i in ids:
        bins[int(max(height[i], 2.5) // HEIGHT_BIN)].append(int(i))
    blocks = []
    for members in bins.values():
        m = np.array(members)
        grown = shapely.unary_union(shapely.buffer(polys[m], MERGE, quad_segs=2))
        closed = grown.buffer(-MERGE, quad_segs=2)
        cent = shapely.centroid(polys[m])
        tree = shapely.STRtree(cent)
        for g in polygons_of(closed):
            g = g.simplify(SIMPLIFY)
            if g.is_empty or g.area < MIN_AREA:
                continue
            holes = [r for r in g.interiors if Polygon(r).area >= MIN_HOLE]
            g = Polygon(g.exterior, holes)
            inside = m[tree.query(g.buffer(0.5), predicate="intersects")]
            if len(inside) == 0:
                continue
            a = area[inside]
            main = int(inside[np.argmax(a)])
            blocks.append({"poly": g, "h": float(np.average(height[inside], weights=a)), "typ": int(typ[main]), "ctx": int(ctx[main]),
                           "pal": int(pal[main]), "n": int(len(inside))})
    return ck, blocks


def run() -> None:
    t0 = time.time()
    with open(STAGE / "buildings_t.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    n = len(B)
    polys = np.array([b["poly"] for b in B], dtype=object)
    G.update(polys=polys, height=np.array([b["height"] for b in B]), area=shapely.area(polys), typ=np.array([b["typ"] for b in B], np.int64),
             ctx=np.array([b["ctx"] for b in B], np.int64), pal=np.array([b["pal"] for b in B], np.int64))
    cx = np.array([b["cx"] for b in B]); cy = np.array([b["cy"] for b in B])
    ci = np.floor((cx - DETAIL[0]) / CHUNK).astype(int); cj = np.floor((cy - DETAIL[1]) / CHUNK).astype(int)
    chunks: dict[tuple[int, int], list[int]] = defaultdict(list)
    for i in range(n):
        chunks[(int(ci[i]), int(cj[i]))].append(i)
    G["chunks"] = {k: np.array(v) for k, v in chunks.items()}
    print(f"  {n:,} buildings in {len(chunks)} chunks at {time.time() - t0:.0f} s", file=sys.stderr)
    workers = max(1, min(9, (os.cpu_count() or 4) - 1))
    out: dict[tuple[int, int], list[dict]] = {}
    stats = Counter()
    with get_context("fork").Pool(workers) as pool:
        for ck, blocks in pool.imap_unordered(do_chunk, sorted(chunks, key=lambda k: -len(chunks[k])), chunksize=4):
            out[ck] = blocks
            stats["blocks"] += len(blocks)
            stats["members"] += sum(b["n"] for b in blocks)
            stats["vertices"] += sum(len(b["poly"].exterior.coords) + sum(len(r.coords) for r in b["poly"].interiors) for b in blocks)
    stats["buildings"] = n
    print(f"lod2: {dict(stats)} ({stats['blocks'] / n:.3f} blocks per building) in {time.time() - t0:.0f} s", file=sys.stderr)
    tmp = STAGE / "lod2.pkl.tmp"
    with open(tmp, "wb") as f:
        pickle.dump({"chunks": out, "stats": dict(stats)}, f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.replace(STAGE / "lod2.pkl")


if __name__ == "__main__":
    run()
