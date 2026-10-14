"""The carriageways round the University of Ghana main gate as the roads stage draws them, for the model to keep clear of
(blender/landmarks/ug_main_gate.py). The site file (tools/hero/landmark_sites.py) has OSM's lines, and the roads stage
moves some of them: the Legon roundabout was rebuilt over the N4's cutting and the avenue's two arms now meet it
elsewhere. Reads the roads stage's wear axes (the centre line and width of every surfaced carriageway); writes pieces
as they are cut per chunk, in metres from the site's anchor.

  cd pipeline && uv run python ../tools/hero/ug_gate_roads.py       -> blender/sites/ug-main-gate-roads.json
"""
from __future__ import annotations

import json
import pickle
from pathlib import Path

from shapely.geometry import Point

ROOT = Path(__file__).resolve().parents[2]
SITE = "ug-main-gate"
CHUNK, X0, Y0 = 500.0, -20000.0, -10000.0          # pipeline/accra_pipeline/frame.py: CHUNK, DETAIL


def main() -> None:
    site = json.load(open(ROOT / "blender/sites" / f"{SITE}.json"))
    ax, ay = site["anchor"]
    area = Point(ax, ay).buffer(site["radius"])
    chunks = pickle.load(open(ROOT / "pipeline/cache/stage/roads.pkl", "rb"))["chunks"]
    ci, cj = int((ax - X0) // CHUNK), int((ay - Y0) // CHUNK)
    seen, out = set(), []
    for i in range(ci - 1, ci + 2):
        for j in range(cj - 1, cj + 2):
            for line, width, *_ in chunks.get((i, j), {}).get("axes", []):
                for part in getattr(line.intersection(area), "geoms", [line.intersection(area)]):
                    if part.geom_type != "LineString" or part.length < 0.5:
                        continue
                    pts = [[round(x - ax, 2), round(y - ay, 2)] for x, y in part.coords]
                    key = (round(width, 1), tuple(map(tuple, pts)))
                    if key not in seen:
                        seen.add(key)
                        out.append({"w": round(float(width), 1), "line": pts})
    dst = ROOT / "blender/sites" / f"{SITE}-roads.json"
    json.dump({"site": SITE, "anchor": [ax, ay], "axes": out}, open(dst, "w"), indent=0)
    print(f"{len(out)} carriageway pieces within {site['radius']} m -> {dst.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
