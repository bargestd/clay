"""The ground under an interchange's routes file, for tools/roads/lmview.py: the game's terrain heights (the pipeline's
detail heightmap, bicubic as the runtime samples it; cuttings' grading left out) on a grid over the routes' box, in the
site's metres (x, y from the anchor, z over the anchor's ground).

  cd pipeline && .venv/bin/python ../tools/roads/siteground.py ../blender/sites/flowerpot-routes.json OUT.json [step] [pad]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
from accra_pipeline.cuts import catmull  # noqa: E402


def main() -> None:
    src, dst = sys.argv[1], sys.argv[2]
    step = float(sys.argv[3]) if len(sys.argv) > 3 else 4.0
    pad = float(sys.argv[4]) if len(sys.argv) > 4 else 60.0
    site = json.load(open(src))
    ax, ay = site["anchor"]
    g0 = site["ground"]
    pts = np.array([r[:2] for rt in site["routes"].values() for r in rt["route"]])
    x0, y0 = pts.min(axis=0) - pad
    x1, y1 = pts.max(axis=0) + pad
    xs = np.arange(x0, x1 + step, step)
    ys = np.arange(y0, y1 + step, step)
    dtm = np.asarray(np.load(Path(__file__).resolve().parents[2] / "pipeline/cache/stage/terrain.npz")["dtm"], np.float64)
    X, Y = np.meshgrid(xs + ax, ys + ay)
    Z = catmull(dtm, X.ravel(), Y.ravel()).reshape(X.shape) - g0
    json.dump({"x0": float(x0), "y0": float(y0), "step": step, "nx": len(xs), "ny": len(ys),
               "z": [round(float(v), 2) for v in Z.ravel()]}, open(dst, "w"))
    print(f"{dst}: {len(xs)} x {len(ys)} at {step} m, z {Z.min():.1f}..{Z.max():.1f}")


main()
