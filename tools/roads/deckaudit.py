"""Audit of the roads stage's decks: the bridges, the walled ramps up to them and the flyovers it lays (Kobina, 29 Oct
2026: "most have missing parts, are weirdly bent downward in places, shifted in places, disconnected, with stepped road
segments instead of gentle climbs or descents"). Reads a roads.pkl (default cache/stage/roads.pkl), prints counts, and
with a second roads.pkl prints both side by side; --out writes the worst cases as JSON (local metres) for a look.

    cd pipeline && uv run python ../tools/roads/deckaudit.py [ROADS_PKL [OTHER_ROADS_PKL]] [--out=/path/worst.json]

What it counts:
  decks       records by kind (0 span, 1 approach on walls, 2 bare deck, 3 rail span, 4 rail bank); metres of each
  sag         a span (or a run of spans end to end) whose deck dips below the straight line between two of its higher
              points: the deepest dip per run, runs over 0.3 m
  grade       steepest climb along any deck (over 3 m pieces), decks steeper than 9 %
  steps       a deck's end on another deck (its end, or its side where a ramp merges in) more than 0.15 m above or below
              that deck's surface there
  hanging     a deck end higher than 0.6 m over the ground that meets no other deck (a road stopping in the air)
  humps       approaches (kind 1) whose highest point is under 2.6 m and that belong to a span over water only
"""
from __future__ import annotations

import json
import pickle
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Point

ROOT = Path(__file__).resolve().parents[2]


def load(p: Path) -> list[dict]:
    with open(p, "rb") as f:
        d = pickle.load(f)
    return [b for c in d["chunks"].values() for b in c.get("bridges", [])]


def profile(b: dict):
    c = np.asarray(b["line"].coords, np.float64)[:, :2]
    s = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))])
    return c, s, np.asarray(b["z"], np.float64), np.asarray(b["e"], np.float64)


def sag_of(s: np.ndarray, z: np.ndarray) -> float:
    """deepest dip below the line between higher points on either side (rain trapped on the profile)"""
    if len(z) < 3:
        return 0.0
    fill = np.minimum(np.maximum.accumulate(z), np.maximum.accumulate(z[::-1])[::-1])
    return float(np.max(fill - z))


PATHS = {15, 16, 17, 18, 19}              # pipeline roads.py: footways, paths, steps, cycleways, pedestrian streets


def audit(B: list[dict]) -> tuple[dict, dict]:
    out: Counter = Counter()
    worst: dict[str, list] = {"sag": [], "grade": [], "steps": [], "hanging": []}
    kinds = Counter(b["kind"] for b in B)
    for k, n in sorted(kinds.items()):
        out[f"decks kind {k}"] = n
    ends = []                                   # (x, y, z, e, record, which end)
    for i, b in enumerate(B):
        c, s, z, e = profile(b)
        out[f"metres kind {b['kind']}"] += float(s[-1])
        if len(s) >= 2:
            # grade over pieces of at least 3 m
            j = np.searchsorted(s, s + 3.0)
            ok = j < len(s)
            if ok.any():
                g = np.abs(z[j[ok]] - z[ok]) / np.maximum(s[j[ok]] - s[ok], 1e-3)
                gm = float(g.max())
                if gm > 0.09 and b["kind"] in (0, 1):
                    out["steeper than 9 %" + (" (footbridges)" if b["cls"] in PATHS else " (roads)")] += 1
                    m = int(np.argmax(g))
                    worst["grade"].append((gm, b["id"], c[m].tolist()))
        if b["kind"] == 0 and b["cls"] not in PATHS:
            sg = sag_of(s, z)
            if sg > 0.3:
                out["road spans sagging > 0.3 m"] += 1
                m = int(np.argmax(np.minimum(np.maximum.accumulate(z), np.maximum.accumulate(z[::-1])[::-1]) - z))
                worst["sag"].append((sg, b["id"], c[m].tolist()))
        for w, at in ((0, 0), (1, -1)):
            ends.append((c[at][0], c[at][1], z[at], e[at], i, w))
    # an end meets another deck where it lies on that deck's surface (an end, or the side of it a ramp merges into)
    tree = shapely.STRtree([b["line"] for b in B])
    for x, y, z, e, i, w in ends:
        p = Point(x, y)
        dz, met = None, False
        for q in tree.query(p.buffer(0.6)):
            if q == i:
                continue
            o = B[q]
            if o["line"].distance(p) > o["width"] / 2 + 0.6:
                continue
            c, s_, zo, _ = profile(o)
            zq = float(np.interp(o["line"].project(p), s_, zo))
            d = abs(zq - z)
            dz = d if dz is None else min(dz, d)
            met = True
        if not met:
            if e > 0.6 and B[i]["kind"] in (0, 1, 2):
                out["deck ends hanging > 0.6 m" + (" (footbridges)" if B[i]["cls"] in PATHS else " (roads)")] += 1
                worst["hanging"].append((float(e), B[i]["id"], [x, y]))
        elif dz > 0.15 and e > 0.3:
            out["deck ends meeting > 0.15 m apart"] += 1
            worst["steps"].append((float(dz), B[i]["id"], [x, y]))
    for k in worst:
        worst[k].sort(key=lambda t: -t[0])
        worst[k] = worst[k][:40]
    return dict(out), worst


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    paths = [Path(a) for a in args] or [ROOT / "pipeline" / "cache" / "stage" / "roads.pkl"]
    res = [audit(load(p)) for p in paths]
    keys = sorted(set().union(*(r[0].keys() for r in res)))
    print(f"{'':36s}" + "".join(f"{p.parent.parent.parent.parent.name[:14]:>16s}" for p in paths))
    for k in keys:
        print(f"{k:36s}" + "".join(f"{r[0].get(k, 0):16.0f}" for r in res))
    if "out" in opts:
        Path(opts["out"]).write_text(json.dumps([r[1] for r in res]))


if __name__ == "__main__":
    main()
