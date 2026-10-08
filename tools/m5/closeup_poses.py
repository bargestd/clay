"""Find a building of a given type near a point and write a close-up camera pose in front of its street-facing wall into tools/m5poses.json.
  cd pipeline && uv run python ../tools/m5/closeup_poses.py --id kojo-shops --near 1373,-6679 --typ 5 --shop --min-front 12 --d 14 --agl 1.8 --pitch 4
  --typ takes a TYP number (src/gen/typology.ts): 2 bungalow, 3 villa, 4 block, 5 mixed, 6 unfinished, 16 tower, 17 midrise
  --roof looks at the roof instead: camera `d` m out from the building centre along the front normal, `agl` m above ground, aimed at the centre.
"""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
import argparse, json, math, pickle, sys
import numpy as np
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.typology import quantised_outer

ap = argparse.ArgumentParser()
ap.add_argument("--id", required=True)
ap.add_argument("--near", required=True, help="x,y in local metres")
ap.add_argument("--typ", type=int, required=True)
ap.add_argument("--shop", action="store_true", help="shopfront flag set")
ap.add_argument("--min-front", type=float, default=6.0)
ap.add_argument("--max-front", type=float, default=60.0)
ap.add_argument("--min-height", type=float, default=0.0)
ap.add_argument("--max-height", type=float, default=999.0)
ap.add_argument("--min-area", type=float, default=0.0)
ap.add_argument("--radius", type=float, default=400.0)
ap.add_argument("--skip", type=int, default=0, help="take the n-th nearest instead of the nearest")
ap.add_argument("--d", type=float, default=14.0)
ap.add_argument("--agl", type=float, default=1.8)
ap.add_argument("--pitch", type=float, default=4.0)
ap.add_argument("--roof", action="store_true")
ap.add_argument("--name", default=None)
a = ap.parse_args()

nx0, ny0 = (float(v) for v in a.near.split(","))
B = pickle.load(open(str(ROOT / "pipeline/cache/stage/buildings_t.pkl"), "rb"))["buildings"]
cands = []
for b in B:
    if b["typ"] != a.typ or b["front"] == 255:
        continue
    if a.shop and not (b["fl"] & 1):
        continue
    d0 = math.hypot(b["cx"] - nx0, b["cy"] - ny0)
    if d0 > a.radius or not (a.min_height <= b["height"] <= a.max_height) or b["poly"].area < a.min_area:
        continue
    q = quantised_outer(b["poly"])
    if b["front"] >= len(q):
        continue
    p0, p1 = q[b["front"]], q[(b["front"] + 1) % len(q)]
    L = float(np.hypot(*(p1 - p0)))
    if not (a.min_front <= L <= a.max_front):
        continue
    cands.append((d0, b, q, p0, p1, L))
cands.sort(key=lambda c: c[0])
if len(cands) <= a.skip:
    sys.exit(f"no candidate ({len(cands)} found)")
d0, b, q, p0, p1, L = cands[a.skip]
area2 = float(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]))
t = (p1 - p0) / L
n = np.array([t[1], -t[0]])                       # to the right of the edge: outward for a counter-clockwise ring
if area2 < 0:
    n = -n                                         # clockwise ring: the pack writer would flip it, so the outward side is the left
mid = (p0 + p1) / 2
if a.roof:
    cam = np.array([b["cx"], b["cy"]]) + n * a.d
    aim = np.array([b["cx"], b["cy"]])
    heading = math.degrees(math.atan2(aim[0] - cam[0], aim[1] - cam[1])) % 360
    horiz = float(np.hypot(*(aim - cam)))
    pitch = -math.degrees(math.atan2(a.agl - b["height"], horiz))
    x, y, back = float(cam[0]), float(cam[1]), 0
else:
    cam = mid + n * a.d
    heading = math.degrees(math.atan2(-n[0], -n[1])) % 360
    x, y, back, pitch = float(cam[0]), float(cam[1]), 0, a.pitch
pose = {"id": a.id, "name": a.name or f"{a.id} (type {a.typ}, front {L:.1f} m, height {b['height']:.1f} m)", "x": round(x, 1), "y": round(y, 1),
        "heading": round(heading, 1), "agl": a.agl, "pitch": round(pitch, 1), "back": back, "bkey": b["key"]}
path = ROOT / "tools/m5poses.json"
poses = json.load(open(path))
poses = [p for p in poses if p["id"] != a.id] + [pose]
json.dump(poses, open(path, "w"), indent=1)
print(f"{a.id}: building {b['key']} typ {b['typ']} ctx {b['ctx']} fl {b['fl']} height {b['height']:.1f} m, front edge {L:.1f} m, party {b['party']:#x}, {d0:.0f} m from the search point -> {pose}")
