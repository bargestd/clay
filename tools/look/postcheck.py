# Do the posts of the hand-built beaches carry anything: every post's head and what is next above it.
#   uv run --no-project --with numpy python tools/look/postcheck.py <whole model .glb> <anchor x,y> [--gap=0.12]
# Reads a whole build and its <name>-posts.json beside it (blender/lib/beach.py writes that with ACCRA_LANDMARK_OUT). Prints every post
# whose head ends in the air, how far under what, and where (local metres of the city).
import json
import sys

import numpy as np

sys.argv, ARGV = [sys.argv[0], sys.argv[1], sys.argv[2], "--only-read"], sys.argv
GAP = next((float(a[6:]) for a in ARGV if a.startswith("--gap=")), 0.12)
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from strawcheck import AN, F, parts  # noqa: E402

posts = [p for p in json.load(open(F.replace(".glb", "-posts.json"))) if p[4] - p[3] > 1.2]
T = np.concatenate([t for _, _, t in parts()])
lo, hi = T[..., :2].min(1), T[..., :2].max(1)
bad = 0
for bid, x, y, z0, z1, r, who in posts:
    gaps = []
    for dx, dy in ((0, 0), (0.7 * r, 0), (-0.7 * r, 0), (0, 0.7 * r), (0, -0.7 * r)):
        q = np.array([x + dx, y + dy])
        t = T[((lo <= q) & (hi >= q)).all(1)]
        a, b, c = t[:, 0], t[:, 1], t[:, 2]
        d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
        k = np.abs(d) > 1e-9
        a, b, c, d = a[k], b[k], c[k], d[k]
        v = ((q[0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (q[1] - a[:, 1])) / d
        w = ((b[:, 0] - a[:, 0]) * (q[1] - a[:, 1]) - (q[0] - a[:, 0]) * (b[:, 1] - a[:, 1])) / d
        k = (v >= 0) & (w >= 0) & (v + w <= 1)
        z = (a[:, 2] + v * (b[:, 2] - a[:, 2]) + w * (c[:, 2] - a[:, 2]))[k]
        if (np.abs(z - z1) < 0.003).sum() > 1:                # (its own head, and what lies on it)
            gaps.append(0.0)
            break
        z = z[(z > z1 - 0.3) & (np.abs(z - z1) > 0.003)]
        gaps.append(z.min() - z1 if len(z) else 99.0)
    g = min(gaps)
    if g > GAP:
        bad += 1
        print(f"{bid or '-':14s} {x + AN[0]:9.2f},{y + AN[1]:9.2f}  head z {z1:6.2f}  " + (f"{g:5.2f} m under what is above it" if g < 90 else "nothing above it") + "  " + who)
print(f"{len(posts)} posts, {bad} carry nothing")
