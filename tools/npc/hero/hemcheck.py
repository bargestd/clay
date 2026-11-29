"""The main character's shirts' hems as he sprints, off line: his meshes as the build dumps them
(build.py --dump=FILE) posed with one thigh forward and one back about his own hip joints (the shirt's weights are his
hips', spine's and thighs' there, so nothing else is needed), each hem's edge measured (how far each of its points
stands off the line through its neighbours, at rest and posed; how far the weights of two points side by side differ)
and drawn from the front, the sides and the back.

  cd pipeline && uv run python ../tools/npc/hero/build.py --dump=/path/h.pkl
  uv run --with matplotlib python ../tools/npc/hero/hemcheck.py /path/h.pkl OUT.png [fwd=55] [back=25]
"""
from __future__ import annotations

import pickle
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import dress as dress_mod  # noqa: E402


def rot_x(a: float) -> np.ndarray:
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def posed(pos: np.ndarray, W: np.ndarray, H: np.ndarray, fwd: float, back: float) -> np.ndarray:
    """his left thigh `fwd` degrees forward, his right `back` degrees back (his knees with them)"""
    out = np.zeros_like(pos)
    done = np.zeros(len(pos))
    for bones, a in (((11, 12, 13), -np.radians(fwd)), ((14, 15, 16), np.radians(back))):
        R = rot_x(a)
        w = W[:, list(bones)].sum(1)
        out += w[:, None] * ((pos - H[bones[0]]) @ R.T + H[bones[0]])
        done += w
    return out + (1 - done)[:, None] * pos


hem = dress_mod.hem


def off_line(p: np.ndarray) -> np.ndarray:
    """each point of a closed line off the middle of its two neighbours (m)"""
    return np.linalg.norm(p - 0.5 * (np.roll(p, 1, 0) + np.roll(p, -1, 0)), axis=1)


def main() -> None:
    d = pickle.loads(Path(sys.argv[1]).read_bytes())
    kv = dict(a.split("=") for a in sys.argv[3:])
    fwd, back = float(kv.get("fwd", 55)), float(kv.get("back", 25))
    H, meshes = d["heads"], d["meshes"]
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import PolyCollection
    keys = dress_mod.SHIRT_MESHES
    views = (("front", 0), ("left", 90), ("back", 180), ("right", 270))
    fig, axs = plt.subplots(len(keys), len(views), figsize=(4 * len(views), 4 * len(keys)), dpi=110)
    sun = np.array([0.3, 0.5, 0.8])
    sun /= np.linalg.norm(sun)
    for r, key in enumerate(keys):
        m = meshes[key]
        W = m["W"]
        q = posed(m["pos"], W, H, fwd, back)
        h = hem(m["pos"], m["tri"])
        a, b = off_line(m["pos"][h]), off_line(q[h])
        dw = np.abs(W[h] - W[np.roll(h, 1)]).sum(1) / 2
        step = np.linalg.norm(m["pos"][h] - m["pos"][np.roll(h, 1)], axis=1)
        print(f"{key}: hem of {len(h)} points, {step.sum() * 100:.0f} cm round, steps {step.min() * 1000:.1f} to {step.max() * 1000:.1f} mm; "
              f"off its line at rest {a.mean() * 1000:.1f} mm (most {a.max() * 1000:.1f}), posed {b.mean() * 1000:.1f} mm (most {b.max() * 1000:.1f}); "
              f"added by the pose: most {np.max(b - a) * 1000:.1f} mm, {int(((b - a) > 0.003).sum())} points over 3 mm; "
              f"weights differ between neighbours by {dw.mean():.3f} (most {dw.max():.3f})")
        pants = meshes["pants"]
        pq = posed(pants["pos"], pants["W"], H, fwd, back)
        for c, (name, deg) in enumerate(views):
            ax = axs[r][c]
            t = np.radians(deg)
            right = np.array([np.cos(t), 0, -np.sin(t)])
            look = np.array([np.sin(t), 0, np.cos(t)])
            polys, cols, depth = [], [], []
            # (the pants as the game draws them under this shirt: their triangles hidden under it left out)
            shown = pants["tri"][~np.isin(pants["tri"], np.flatnonzero(pants["by"][key])).all(1)] if "by" in pants else pants["tri"]
            for P, T, base in ((pq, shown, np.array([0.25, 0.27, 0.35])), (q, m["tri"], np.array([0.85, 0.8, 0.7]))):
                tp = P[T]
                nrm = np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0])
                nrm /= np.maximum(np.linalg.norm(nrm, axis=1), 1e-12)[:, None]
                # (lit from the viewer's side, both faces)
                lit = 0.35 + 0.65 * np.abs(nrm @ (look * 0.8 + np.array([0, 0.6, 0])) / 1.0).clip(0, 1)
                polys.append(np.stack([tp @ right, tp[:, :, 1]], -1))
                cols.append(base[None] * lit[:, None])
                depth.append(tp.mean(1) @ look)
            polys, cols, depth = np.concatenate(polys), np.concatenate(cols), np.concatenate(depth)
            o = np.argsort(depth)
            ax.add_collection(PolyCollection(polys[o], facecolors=cols[o].clip(0, 1), edgecolors="none", antialiased=False))
            hp = q[h]
            vis = (hp @ look) > np.median(hp @ look)
            if "edge" in kv:
                ax.plot((hp @ right)[vis], hp[vis, 1], ".", ms=1.5, color="red")
            y0 = H[0][1]
            ax.set_xlim(-0.3, 0.3)
            ax.set_ylim(y0 - 0.33, y0 + 0.27)
            ax.set_aspect("equal")
            ax.set_axis_off()
            ax.set_title(f"{key} {name}", fontsize=8)
    fig.tight_layout()
    fig.savefig(sys.argv[2])
    print("drawn:", sys.argv[2])


if __name__ == "__main__":
    main()
