"""Junctions of main roads that have no traffic signals in the data (OSM maps 57 signalised junctions in the detail
area; Accra has more). Lists the candidates, biggest first, for checking against Street View (look only), and writes
them as JSON with latitude and longitude.

    cd pipeline && uv run python ../tools/roads/sigcand.py [--out=/path/cand.json] [--top=80]

A candidate: a node where carriageways of two different roads meet on the ground, both tertiary or bigger and one of
them secondary or bigger, that is not a roundabout, not a slip road joining at a shallow angle, and has no signal site
within 70 m. Its score is the lanes entering it.
"""
from __future__ import annotations

import json
import math
import pickle
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
from accra_pipeline import roads as R  # noqa: E402
from accra_pipeline.frame import DETAIL  # noqa: E402
from accra_pipeline import frame  # noqa: E402

LINKS = {5, 6, 7, 8, 9}


def bearing_at(line, at_start: bool) -> float:
    cs = list(line.coords)
    (x0, y0), (x1, y1) = (cs[0], cs[min(len(cs) - 1, 2)]) if at_start else (cs[-1], cs[max(0, len(cs) - 3)])
    return math.degrees(math.atan2(x1 - x0, y1 - y0)) % 360


def candidates(ways: list, sites: list) -> list[dict]:
    node_ways = defaultdict(list)
    for k, w in enumerate(ways):
        if w["bridge"]:
            continue
        ids = w["ids"]
        for i, n in enumerate(ids):
            node_ways[n].append((k, i))
    out = []
    for n, ks in node_ways.items():
        wk = sorted({k for k, _ in ks})
        if len(wk) < 2:
            continue
        ws = [ways[k] for k in wk]
        if any(w["roundabout"] for w in ws):
            continue
        k0, i0 = ks[0]
        x, y = ways[k0]["line"].coords[i0]
        if not (DETAIL[0] <= x < DETAIL[2] and DETAIL[1] <= y < DETAIL[3]):
            continue
        # legs: every direction a carriageway leaves the node in
        legs = []
        for k, i in ks:
            w = ways[k]
            cs = list(w["line"].coords)
            if i > 0:
                bx, by = cs[max(0, i - 2)]
                legs.append((math.degrees(math.atan2(bx - x, by - y)) % 360, w))
            if i < len(cs) - 1:
                bx, by = cs[min(len(cs) - 1, i + 2)]
                legs.append((math.degrees(math.atan2(bx - x, by - y)) % 360, w))
        roads = {(w["name"] or f"#{w['id']}") for _, w in legs if w["cls"] not in LINKS}
        if len(roads) < 2:
            continue                           # one road and its slip roads: a merge
        best = min(w["cls"] for _, w in legs if w["cls"] not in LINKS)
        if best > 3:
            continue
        # two roads must cross or meet at an angle: some pair of legs of different roads 50 to 130 degrees apart
        cross = False
        for a, wa in legs:
            for b, wb in legs:
                if wa["cls"] in LINKS or wb["cls"] in LINKS or (wa["name"] or wa["id"]) == (wb["name"] or wb["id"]):
                    continue
                d = abs((a - b + 180) % 360 - 180)
                if 50 <= d <= 130:
                    cross = True
        if not cross:
            continue
        if any(math.hypot(s["x"] - x, s["y"] - y) < 70 + s.get("r", 0) for s in sites):
            continue
        lanes = sum((w["lanes"] if w["oneway"] else max(1, w["lanes"] // 2)) for _, w in legs) / 2
        dual = sum(1 for _, w in legs if w["oneway"] and w.get("partner"))
        out.append({"node": int(n), "x": round(x, 1), "y": round(y, 1), "roads": sorted(roads), "best": best, "legs": len(legs),
                    "lanes": round(lanes, 1), "dual": dual})
    # one candidate a junction: the nodes of a dual carriageway's crossing are 10 to 30 m apart
    out.sort(key=lambda c: (-c["lanes"], c["best"]))
    kept = []
    for c in out:
        near = next((k for k in kept if math.hypot(k["x"] - c["x"], k["y"] - c["y"]) < 60), None)
        if near is not None:
            near["nodes"].append(c["node"]); near["lanes"] += c["lanes"] * 0.5
            near["roads"] = sorted(set(near["roads"]) | set(c["roads"]))
            continue
        c["nodes"] = [c["node"]]
        kept.append(c)
    kept.sort(key=lambda c: (-c["lanes"], c["best"]))
    return kept


def main() -> None:
    out_path = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--out=")), None)
    top = int(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--top=")), 80))
    with open(R.STAGE / "roads.pkl", "rb") as f:
        rs = pickle.load(f)
    sg = json.loads((R.CACHE.parent.parent / "public" / "data" / "v1" / "signals.json").read_text())
    cands = candidates(rs["ways"], sg["sites"])
    for c in cands:
        lon, lat = frame.to_lonlat(c["x"], c["y"])
        c["lat"], c["lon"] = round(float(lat), 6), round(float(lon), 6)
    print(f"{len(sg['sites'])} signal sites in the data; {len(cands)} unsignalised junctions of main roads")
    for c in cands[:top]:
        print(f"  {c['lanes']:5.1f} lanes  cls {c['best']}  ({c['x']:8.1f}, {c['y']:8.1f})  {c.get('lat', '')}, {c.get('lon', '')}  {' x '.join(c['roads'])[:90]}")
    if out_path:
        Path(out_path).write_text(json.dumps(cands, indent=1))


if __name__ == "__main__":
    main()
