"""Print the M5 type and district-profile mix within 300 m of each pose (needs cache/stage/buildings_t.pkl from the typology stage).
  cd pipeline && uv run python ../tools/m5/district_types.py"""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
import pickle, sys, json
import numpy as np
from collections import Counter
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.typology import TYP, CTX
INV = {v: k for k, v in TYP.items()}; INVC = {v: k for k, v in CTX.items()}
d = pickle.load(open(str(ROOT / "pipeline/cache/stage/buildings_t.pkl"), "rb"))
B = d["buildings"]
cx = np.array([b["cx"] for b in B]); cy = np.array([b["cy"] for b in B])
poses = json.load(open(str(ROOT / "tools/m5poses.json")))
seen = set()
for p in poses:
    if (p["x"], p["y"]) in seen or p["id"] in ("nima-street", "makola-kojo"): continue
    seen.add((p["x"], p["y"]))
    m = np.hypot(cx - p["x"], cy - p["y"]) < 300
    idx = np.flatnonzero(m)
    c = Counter(INV[B[i]["typ"]] for i in idx); cc = Counter(INVC[B[i]["ctx"]] for i in idx)
    print(f"{p['id']:14s} n={len(idx):5d} types {dict(c.most_common(9))}\n{'':14s} ctx {dict(cc.most_common(4))}")
