"""List named examples per coarse type with lat/lon (used to find places to look at in Street View).
  cd pipeline && uv run python ../tools/m5/find_named_types.py"""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
import pickle, sys, math
from collections import Counter, defaultdict
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.common import BTYPE
from accra_pipeline.frame import to_lonlat
INV = {v: k for k, v in BTYPE.items()}
d = pickle.load(open(str(ROOT / "pipeline/cache/stage/buildings_h.pkl"), "rb"))
B = d["buildings"]
print("total", len(B))
cnt = Counter(INV[b["type"]] for b in B)
print(dict(cnt.most_common()))
# footprint area / vertex-count stats
import numpy as np
areas = np.array([b["poly"].area for b in B])
nv = np.array([len(b["poly"].exterior.coords) - 1 for b in B])
print("area pct 5/25/50/75/95/99:", np.percentile(areas, [5, 25, 50, 75, 95, 99]).round(1))
print("vertices pct 50/75/90/95/99/99.9:", np.percentile(nv, [50, 75, 90, 95, 99, 99.9]))
print("with holes:", sum(1 for b in B if len(b["poly"].interiors)), " max verts:", nv.max())
named = defaultdict(list)
for b in B:
    if b.get("name") and INV[b["type"]] in ("church", "mosque", "school", "hospital", "hotel", "office", "civic", "industrial", "commercial", "retail", "apartments"):
        named[INV[b["type"]]].append(b)
for t, lst in named.items():
    lst.sort(key=lambda b: -b["poly"].area)
    print(f"--- {t}: {len(lst)} named")
    for b in lst[:6]:
        lon, lat = to_lonlat(b["cx"], b["cy"])
        print(f"   {b['name'][:44]:44s} area {b['poly'].area:7.0f} m2  h {b['height']:5.1f}  {lat:.5f},{lon:.5f}  key {b['key']}")
