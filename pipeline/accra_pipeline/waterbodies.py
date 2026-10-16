"""Stage: water bodies -> public/data/v1/water.json

The city's inland water bodies (terrain.py hydro: the OSM water areas the ground is flattened under, each with its
level) with their outlines, for the editor's Water bodies (src/editor/modules/water.tsx), where each can be picked and
reshaped. The outline is the OSM polygon's largest part, its outer ring simplified to SIMPLIFY m, in local metres
(x east, y north) like everything else. Not needed to fly: the editor reads it when it opens.

  cd pipeline && PYTHONPATH=. uv run python -m accra_pipeline.waterbodies
"""
from __future__ import annotations

import json
import os
import pickle
import sys

import numpy as np
import shapely

from .fetch import CACHE

STAGE = CACHE / "stage"
SIMPLIFY = 1.5


def run(out=None) -> None:
    """into `out` (pack's OUT: public/data/v1 unless it writes elsewhere)"""
    if out is None:
        from .pack import OUT as out
    terr = np.load(STAGE / "terrain.npz")
    bodies = json.loads(str(terr["water"]))
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    geo = {key: g for key, _t, g in osm["areas"]}
    found, missing = [], 0
    for b in bodies:
        g = geo.get(b["osm"])
        if g is None or g.is_empty:
            missing += 1
            continue
        g = shapely.make_valid(g)
        parts = [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon"]
        if not parts:
            missing += 1
            continue
        p = max(parts, key=lambda q: q.area).simplify(SIMPLIFY, preserve_topology=True)
        ring = [[round(x, 1), round(y, 1)] for x, y in list(p.exterior.coords)[:-1]]
        if len(ring) >= 3:
            found.append({**b, "ring": ring})
    dst = out / "water.json"
    tmp = dst.with_suffix(".json.tmp")
    tmp.write_text(json.dumps({"bodies": found}, separators=(",", ":")))
    os.replace(tmp, dst)
    pts = sum(len(b["ring"]) for b in found)
    print(f"water bodies: {len(found)} with outlines ({pts} points, {dst.stat().st_size / 1e3:.0f} KB), {missing} without -> {dst}",
          file=sys.stderr)


if __name__ == "__main__":
    run()
