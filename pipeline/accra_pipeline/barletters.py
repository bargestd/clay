"""The bars' name boards, their words as outlines (Kobina, 22 Dec 2026: signs that hold up from a few steps away). The
boards are pictures of 506 x 96 px pressed to a sixth of a byte a pixel (barart.py, bartex.py): whole at ten metres, in
blocks at four. Here every board is drawn once more, each word it lays down is caught as the mask the painter used, and
its outline traced: pipeline/cache/barkit/letters.json, from which blender/lib/barkit.py sets the same words over the
picture as faces, near the camera only. The colour of each is what the finished picture has inside it, so the sun and the
grime are in it.

Run from pipeline/: `uv run --with matplotlib python -m accra_pipeline.barletters [name...]`, after barart."""
from __future__ import annotations

import json
import sys
import time

import numpy as np
from contourpy import FillType, contour_generator
from shapely.geometry import MultiPolygon, Polygon

from . import barart as A
from .barpaint import Pic

SKIP = ()
EPS = 0.32                                           # (how far an outline may cut a corner: px of the picture, 6 mm each)


def catch():
    """the painter's hand watched: every word laid down, in order, and what with"""
    words, paint, gilt = Pic.words, Pic.paint, A.gilt

    def words_(s, *a, **k):
        m = words(s, *a, **k)
        s.__dict__.setdefault("_words", []).append(m)
        return m

    def paint_(s, m, c, *a, **k):
        if any(m is w for w in s.__dict__.get("_words", ())):
            s.__dict__.setdefault("_runs", []).append(("paint", m))
        return paint(s, m, c, *a, **k)

    def gilt_(p, m, *a, **k):
        r = gilt(p, m, *a, **k)
        p.__dict__.setdefault("_runs", []).append(("gilt", m))
        return r

    Pic.words, Pic.paint, A.gilt = words_, paint_, gilt_


def small(m: np.ndarray, ss: int) -> np.ndarray:
    h, w = m.shape
    return m.reshape(h // ss, ss, w // ss, ss).mean((1, 3))


def outlines(m: np.ndarray, ss: int) -> list:
    """[[outer ring, hole, ...], ...] in tenths of a px of the picture, y down"""
    z = np.pad(m, 1)
    pts, offs = contour_generator(z=z, fill_type=FillType.OuterOffset).filled(0.5, 9.0)
    out = []
    for p, o in zip(pts, offs):
        rings = [(p[a:b] - 0.5) / ss for a, b in zip(o, o[1:])]
        g = Polygon(rings[0], rings[1:]).buffer(0).simplify(EPS)
        for q in g.geoms if isinstance(g, MultiPolygon) else [g]:
            if q.area < 2.5:
                continue
            rs = [np.round(np.asarray(r.coords)[:-1] * 10).astype(int).tolist() for r in [q.exterior, *(h for h in q.interiors if Polygon(h).area > 0.5)]]
            if all(len(r) > 2 for r in rs):
                out.append(rs)
    return out


def main(only: list[str]) -> None:
    catch()
    f = A.OUT / "letters.json"
    done = json.loads(f.read_text()) if f.exists() and only else {}
    for name in A.PLACE:
        if not name.startswith(("name-", "sign-")) or name in SKIP or (only and name not in only):
            continue
        t = time.time()
        p = A.DRAW[name]()
        runs = p.__dict__.get("_runs", []) if isinstance(p, Pic) else []
        if isinstance(p, Pic) and not any(m is w for _, m in runs for w in p.__dict__.get("_words", ())):
            runs = runs + [("paint", w) for w in p.__dict__.get("_words", [])]      # (words cut in or worked into another shape)
        if not runs:
            print(f"{name:20s} no words caught")
            continue
        px = p.done()[..., :3].astype(float)
        lo = [small(m, p.ss) for _, m in runs]
        rows = []
        for i, (kind, m) in enumerate(runs):
            seen = lo[i] * (1 - np.max(lo[i + 1:], axis=0)) if i + 1 < len(runs) else lo[i]
            q = np.sort(seen.ravel())[-40:].min()
            if seen.max() < 0.35:                            # (another word right over it: nothing of it shows)
                continue
            c = np.median(px[seen >= max(0.35, min(0.95, q))], axis=0)
            g = outlines(m, p.ss)
            if g:
                rows.append({"k": kind, "c": "#" + "".join(f"{int(round(v)):02x}" for v in c), "p": g})
        done[name] = {"w": p.w, "h": p.h, "runs": rows}
        n = sum(len(r) for q in rows for g in q["p"] for r in g)
        print(f"{name:20s} {len(rows)} runs, {n} points, {' '.join(q['k'][0] + q['c'] for q in rows)}  {time.time() - t:.1f} s", flush=True)
    f.write_text(json.dumps(done, separators=(",", ":")) + "\n")
    print(f"{f}: {f.stat().st_size / 1000:.0f} kB, {len(done)} boards")


if __name__ == "__main__":
    main(sys.argv[1:])
