"""Print built coverage / mean footprint / height medians around each pose, for calibrating the district-profile thresholds in typology.py.
  cd pipeline && uv run python ../tools/m5/context_calibration.py"""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
import pickle, sys, json
import numpy as np
from scipy import ndimage
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.frame import DETAIL
d = pickle.load(open(str(ROOT / "pipeline/cache/stage/buildings_t.pkl"), "rb"))
B = d["buildings"]
cx = np.array([b["cx"] for b in B]); cy = np.array([b["cy"] for b in B]); area = np.array([b["poly"].area for b in B]); h = np.array([b["height"] for b in B])
CELL = 10.0
nx = int(round((DETAIL[2] - DETAIL[0]) / CELL)); ny = int(round((DETAIL[3] - DETAIL[1]) / CELL))
gi = np.clip(((cx - DETAIL[0]) / CELL).astype(int), 0, nx - 1); gj = np.clip(((DETAIL[3] - cy) / CELL).astype(int), 0, ny - 1)
flat = gj * nx + gi
a_sum = np.bincount(flat, weights=area, minlength=nx * ny).reshape(ny, nx)
cnt = np.bincount(flat, minlength=nx * ny).reshape(ny, nx).astype(float)
for W in (11, 21, 31):
    cov = ndimage.uniform_filter(a_sum, size=W, mode="constant") / 100.0
    cn = ndimage.uniform_filter(cnt, size=W, mode="constant") * W * W
    ma = ndimage.uniform_filter(a_sum, size=W, mode="constant") * W * W / np.maximum(cn, 1e-6)
    cb, mb = cov[gj, gi], ma[gj, gi]
    print("window", W, "cells; city coverage pct 10/25/50/75/90/97:", np.percentile(cb, [10, 25, 50, 75, 90, 97]).round(2))
    poses = json.load(open(str(ROOT / "tools/m5poses.json")))
    for p in poses:
        if p["id"] in ("nima-street", "makola-kojo", "osu-1st-lane"): continue
        m = np.hypot(cx - p["x"], cy - p["y"]) < 200
        print(f"   {p['id']:14s} cov median {np.median(cb[m]):.2f}  meanA median {np.median(mb[m]):.0f}  height median {np.median(h[m]):.1f}")
