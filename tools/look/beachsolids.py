# The beaches' bars for the physics' own walk test (wasm/accra-phys/examples/barwalk.rs): round each bar its floors, its walls and
# the terrain, sorted as the game sorts them (src/gen/collide.ts), and the ways tools/look/beachcheck.py --walks found.
#   uv run --no-project --with numpy python tools/look/beachsolids.py <walks.json> <out folder>
import json
import sys
from pathlib import Path

import numpy as np

W, OUT = Path(sys.argv[1]), Path(sys.argv[2])
KEEP = [a for a in sys.argv[3:] if a.startswith("--dir=")]
sys.argv = sys.argv[:1] + KEEP
sys.path.insert(0, str(Path(__file__).parent))
import beachcheck as B

OUT.mkdir(parents=True, exist_ok=True)
sites, names = {}, []
walks = json.loads(W.read_text())
bars = json.loads((B.ROOT / "blender/sites/beach-bars.json").read_text())["bars"]
# (a way laid by hand through something that is no bar: its name starts with its site's, as "laboma-block")
bars += [{"id": k, "site": k.split("-")[0]} for k in walks if k not in {b["id"] for b in bars}]
for b in bars:
    lid = b["site"] + "-beach"
    if lid not in sites:
        site, h = json.loads((B.ROOT / f"blender/sites/{lid}.json").read_text()), json.loads((B.ROOT / f"blender/sites/{lid}-heights.json").read_text())
        g0 = B.terrain(h, 0, 0)
        t = B.triangles(B.DIR / f"{lid}-col.glb", exact=True)
        sites[lid] = (site["anchor"], h, g0, {k: v + [0, 0, g0] for k, v in t.items()})
    if b["id"] not in walks:
        print("no way for", b["id"])
        continue
    (ax, ay), h, g0, t = sites[lid]
    way = np.array([[*p, 0 if i < len(ps) - 1 else 1] for _, ps in walks[b["id"]] for i, p in enumerate(ps)], float)
    c = way[0, :2].copy()
    lo, hi = way[:, :2].min(0) - 6 - [ax, ay], way[:, :2].max(0) + 6 - [ax, ay]
    near = lambda q: q[(q[..., :2].max(1) > lo).all(1) & (q[..., :2].min(1) < hi).all(1)]
    xs, ys = np.arange(lo[0], hi[0] + 2, 2.0), np.arange(lo[1], hi[1] + 2, 2.0)
    z = np.array([[B.terrain(h, x, y) for x in xs] for y in ys])
    P = lambda i, j: [xs[i], ys[j], z[j][i]]
    land = np.array([q for j in range(len(ys) - 1) for i in range(len(xs) - 1) for q in ([P(i, j), P(i + 1, j), P(i + 1, j + 1)], [P(i, j), P(i + 1, j + 1), P(i, j + 1)])])
    # (three.js axes about the way's first point)
    three = lambda q: np.stack([q[..., 0] + ax - c[0], q[..., 2], -(q[..., 1] + ay - c[1])], -1).astype("<f4")
    for k, q in (("g", near(t["ground"])), ("s", near(t["solid"])), ("t", land)):
        three(q).tofile(OUT / f"{b['id']}-{k}.f32")
    np.stack([way[:, 0] - c[0], way[:, 2], -(way[:, 1] - c[1]), way[:, 3]], -1).astype("<f4").tofile(OUT / f"{b['id']}-w.f32")
    names.append(b["id"])
print(len(names), "bars")
