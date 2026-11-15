"""Interchange kits from the pipeline's elevated parts -> src/roads/interchanges.gen.ts (src/roads/interchange.ts builds them).

  cd pipeline && uv run python ../tools/roads/interchanges.py [--roads=ROADS_PKL] [--out=GEN_TS]

For each interchange: the elevated ways near its centre, taken whole (every chunk piece of each way, so a kit never
ends in the middle of a deck), plus any other piece whose middle falls inside their hull; the hull (1 m out) is the
zone where the runtime leaves the pipeline's own decks out. Pieces of a way are joined across chunk cuts into one deck
with its heights above the ground (`e`), its absolute heights (`z`: what the lanes on it are given, traffic.py) and
barrier flags, relative to the centre. The kit is then a placed structure:
the toolbox moves, turns and stretches it, scales its levels and raises, lowers, hides or re-types single decks.
"""
from __future__ import annotations

import json
import math
import pickle
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import numpy as np  # noqa: E402
import shapely  # noqa: E402
from shapely.geometry import MultiPoint, Point  # noqa: E402

from accra_pipeline.frame import to_local  # noqa: E402

# id, name, lat, lon, radius (m) for the seed (the hull grows to take whole ways)
SITES = [
    # (the Kwame Nkrumah Interchange at Circle is laid by hand and modelled: pipeline viaducts.py INTERCHANGES "circle",
    # blender/landmarks/circle.py)
    # (Ako Adjei is drawn by hand and modelled: pipeline drawn.py, blender/landmarks/cut_ako_adjei.py)
    ("ic-obetsebi", "Obetsebi Lamptey Interchange", 5.56075, -0.22929, 380),
    # (Tetteh Quarshie is earthworks and a modelled bridge: pipeline earthworks.py, blender/landmarks/cut_tq.py)
    ("ic-pokuase", "Pokuase Interchange", 5.68363, -0.27695, 380),
    # (the Flower Pot Interchange likewise: INTERCHANGES "flowerpot", blender/landmarks/flowerpot.py)
    ("ic-apenkwa", "Apenkwa Interchange", 5.62018, -0.22980, 200),
    ("ic-mallam", "Mallam Interchange", 5.57133, -0.28350, 500),
    ("ic-airporthills", "Airport Hills Flyover", 5.61934, -0.15268, 220),
    ("ic-atomic", "Atomic Junction Interchange", 5.66640, -0.17725, 300),
    ("ic-achimota", "Achimota Flyover", 5.63452, -0.23992, 300),
    ("ic-ofankor", "Ofankor Flyover", 5.65824, -0.26596, 300),
    ("ic-hillalimann", "Hilla Limann Highway Flyover", 5.57344, -0.19879, 220),
]


# half widths of ground roads by class (m), at least lanes x 1.75
HALF = {"motorway": 7.0, "trunk": 6.0, "primary": 5.0, "secondary": 4.0, "tertiary": 3.5, "motorway_link": 3.5, "trunk_link": 3.5,
        "primary_link": 3.2, "secondary_link": 3.0, "tertiary_link": 3.0, "unclassified": 3.0, "residential": 2.8, "service": 2.2}


def main() -> None:
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    roads = pickle.load(open(opts.get("roads", ROOT / "pipeline/cache/stage/roads.pkl"), "rb"))
    osm = pickle.load(open(ROOT / "pipeline/cache/stage/osm.pkl", "rb"))
    names = {wid: t.get("name") or t.get("ref") for wid, t, c, n in osm["roads"]}
    # ground roads (for the piers to keep clear of): vehicle ways that are not bridges, with a half width
    ground = []
    for wid, t, c, n in osm["roads"]:
        hw_ = HALF.get(t.get("highway"))
        if hw_ is None or t.get("bridge") in ("yes", "viaduct") or len(c) < 2:
            continue
        try:
            lanes = int(str(t.get("lanes", "")).split(";")[0])
            hw_ = max(hw_, lanes * 1.75)
        except ValueError:
            pass
        ground.append((np.asarray(c, float), hw_))
    gtree = shapely.STRtree([shapely.LineString(c) for c, _ in ground])
    parts = []          # every chunk piece of every elevated way
    seen = set()
    for ck, ch in roads["chunks"].items():
        for b in ch["bridges"]:
            cs = np.asarray(b["line"].coords)
            key = (b["id"], round(float(cs[0, 0]), 2), round(float(cs[0, 1]), 2), len(cs))
            if key in seen:
                continue
            seen.add(key)
            mid = b["line"].interpolate(0.5, normalized=True)
            parts.append({"id": int(b["id"]), "cs": cs, "e": np.asarray(b["e"], float), "z": np.asarray(b["z"], float),
                          "flags": np.asarray(b["flags"], int),
                          "w": float(b["width"]), "mat": int(b["mat"]), "kind": int(b["kind"]), "lanes": int(b["lanes"]),
                          "oneway": bool(b["oneway"]), "mid": (mid.x, mid.y)})
    by_id = defaultdict(list)
    for i, p in enumerate(parts):
        by_id[p["id"]].append(i)
    mids = np.array([p["mid"] for p in parts])
    out = []
    claimed: set[int] = set()
    for sid, name, lat, lon, radius in SITES:
        cx, cy = to_local(lon, lat)
        cx, cy = float(cx), float(cy)
        near = set(np.nonzero(np.hypot(mids[:, 0] - cx, mids[:, 1] - cy) < radius)[0].tolist())
        take = set()
        for _ in range(6):                       # whole ways, then whatever else lies in their hull or meets their ends
            ids = {parts[i]["id"] for i in near}
            take = {j for wid in ids for j in by_id[wid]} - claimed
            hull = MultiPoint([tuple(c) for j in take for c in parts[j]["cs"]]).convex_hull.buffer(1.0)
            inside = {j for j in range(len(parts)) if j not in claimed and hull.contains(Point(parts[j]["mid"]))}
            # the short pieces a ramp runs out on (the next way's first metres, a slip road leaving at the ramp's
            # foot) belong to the kit: built with it, their ends are joined to its decks
            ends = np.array([c for j in take for c in (parts[j]["cs"][0], parts[j]["cs"][-1])]) if take else np.zeros((0, 2))
            for j in range(len(parts)):
                if j in claimed or j in take or j in inside or not len(ends) or len(parts[j]["cs"]) < 2:
                    continue
                pc = parts[j]["cs"]
                if float(np.hypot(*(np.diff(pc, axis=0)).T).sum()) > 60.0:
                    continue
                if min(np.hypot(ends[:, 0] - pc[0][0], ends[:, 1] - pc[0][1]).min(), np.hypot(ends[:, 0] - pc[-1][0], ends[:, 1] - pc[-1][1]).min()) < 3.0:
                    inside.add(j)
            if inside <= take:
                break
            near = take | inside
        take = {j for j in take | {j for j in range(len(parts)) if j not in claimed and hull.contains(Point(parts[j]["mid"]))}}
        claimed |= take
        decks = []
        for wid in sorted({parts[j]["id"] for j in take}):
            for chain in join_parts([parts[j] for j in by_id[wid] if j in take]):
                cs, e, z, fl = chain["cs"], chain["e"], chain["z"], chain["fl"]
                deck = {
                    "id": f"w{wid}" + (f"-{chain['n']}" if chain["n"] else ""),
                    "w": round(chain["w"], 2), "lanes": chain["lanes"], "oneway": chain["oneway"], "span": chain["kind"] == 0,
                    "mat": chain["mat"],
                    "path": [[round(float(x - cx), 2), round(float(y - cy), 2)] for x, y in cs],
                    "e": [round(float(v), 2) for v in e], "z": [round(float(v), 2) for v in z], "fl": [int(v) for v in fl],
                }
                if names.get(wid):
                    deck["name"] = names[wid]
                decks.append(deck)
        ring = [[round(x - cx, 2), round(y - cy, 2)] for x, y in hull.exterior.coords[:-1]]
        under = []
        for j in gtree.query(hull, predicate="intersects"):
            c, hw_ = ground[j]
            for a_, b_ in zip(c[:-1], c[1:]):
                if hull.intersects(shapely.LineString([a_, b_])):
                    under.append([round(float(a_[0] - cx), 1), round(float(a_[1] - cy), 1), round(float(b_[0] - cx), 1), round(float(b_[1] - cy), 1), round(hw_, 1)])
        out.append({"id": sid, "name": name, "x": round(cx, 2), "y": round(cy, 2), "zone": ring, "decks": decks, "under": under})
        print(f"{sid}: {len(decks)} decks from {len(take)} pieces, zone {hull.area / 1e4:.1f} ha", file=sys.stderr)
    dst = Path(opts.get("out", ROOT / "src/roads/interchanges.gen.ts"))
    body = ",\n".join("  " + json.dumps(s, separators=(",", ":")) for s in out)
    dst.write_text("// Generated by tools/roads/interchanges.py from the pipeline's elevated parts (do not edit; the toolbox edits them).\n"
                   "import type { InterchangeSite } from './types';\n\n"
                   f"export const INTERCHANGE_SITES: InterchangeSite[] = [\n{body},\n];\n")
    print(f"{len(out)} interchanges -> {dst} ({dst.stat().st_size / 1e3:.0f} kB)")


def join_parts(ps: list) -> list:
    """Chain a way's chunk pieces end to start; a span and an approach of the same way stay separate decks."""
    ps = sorted(ps, key=lambda p: 0)
    chains = []
    used = [False] * len(ps)
    n = 0
    for i, p in enumerate(ps):
        if used[i]:
            continue
        used[i] = True
        cs, e, z, fl = [p["cs"]], [p["e"]], [p["z"]], [p["flags"]]
        head, tail = p["cs"][0], p["cs"][-1]
        grown = True
        while grown:
            grown = False
            for j, q in enumerate(ps):
                if used[j] or q["kind"] != p["kind"] or abs(q["w"] - p["w"]) > 0.05:
                    continue
                if math.dist(q["cs"][0], tail) < 0.3:
                    cs.append(q["cs"][1:]); e.append(q["e"][1:]); z.append(q["z"][1:]); fl.append(q["flags"][1:]); tail = q["cs"][-1]
                elif math.dist(q["cs"][-1], head) < 0.3:
                    cs.insert(0, q["cs"][:-1]); e.insert(0, q["e"][:-1]); z.insert(0, q["z"][:-1]); fl.insert(0, q["flags"][:-1]); head = q["cs"][0]
                else:
                    continue
                used[j] = True
                grown = True
        chains.append({"cs": np.concatenate(cs), "e": np.concatenate(e), "z": np.concatenate(z), "fl": np.concatenate(fl), "w": p["w"], "lanes": p["lanes"],
                       "oneway": p["oneway"], "kind": p["kind"], "mat": p["mat"], "n": n})
        n += 1
    if len(chains) == 1:
        chains[0]["n"] = 0
    return chains


if __name__ == "__main__":
    main()
