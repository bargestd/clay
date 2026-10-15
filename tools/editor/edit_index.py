"""public/data/v1/ways-edit.json (the editor's road index, roads.py write_edit_index) from what the last roads run left,
without running it: the main roads, tertiaries and links from the stage's roads.pkl (as the stage left them), the minor
roads from ways.json (their lines before the buildings beside them narrowed them). The next roads run writes the file
itself, from every road as it lays it out.

    cd pipeline && uv run python ../tools/editor/edit_index.py
"""
import json
import pickle
import sys
from pathlib import Path

from shapely.geometry import LineString

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
from accra_pipeline import roads  # noqa: E402
from accra_pipeline.fetch import CACHE  # noqa: E402

V1 = CACHE.parent.parent / "public" / "data" / "v1"
meta = pickle.load(open(CACHE / "stage" / "roads.pkl", "rb"))["ways"]
minor = json.loads((V1 / "ways.json").read_text())["ways"]
mat = {r[0]: r[3] for r in minor}
ways = [{**w, "mat": mat.get(w["id"], -1)} for w in meta]
have = {w["id"] for w in meta}
for wid, cls, wdm, m, _src, _p, flat in minor:
    if wid in have:
        continue
    pts, x, y = [(flat[0], flat[1])], flat[0], flat[1]
    for i in range(2, len(flat) - 1, 2):
        x += flat[i]; y += flat[i + 1]
        pts.append((x, y))
    if len(pts) < 2:
        continue
    ways.append({"id": wid, "cls": cls, "width": wdm / 10, "lanes": 1 if cls in (13, 14) else 2, "oneway": False, "bridge": False,
                 "roundabout": False, "name": None, "line": LineString(pts), "mat": m})
roads.write_edit_index(ways)
