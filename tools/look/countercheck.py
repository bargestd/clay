"""What stands on the beach bars' counters, and the glass racks over them, by their boxes: do two things meet, does one reach
over the counter's edge, does a beer tap stand in somebody's goods, do two racks meet or a rack end beyond its counter. The
same reading of a counter as pipeline/accra_pipeline/beach.py bars(), which deals the goods: run it after that.

  python3 tools/look/countercheck.py [-v: every counter's things from left to right]

Reads src/render/tradeKinds.json, blender/sites/beach-{bars,signs}.json and pipeline/cache/barkit/stands.json."""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KINDS = {k["id"]: k for k in json.loads((ROOT / "src/render/tradeKinds.json").read_text())["kinds"]}
BARS = json.loads((ROOT / "blender/sites/beach-bars.json").read_text())["bars"]
TAPS = json.loads((ROOT / "blender/sites/beach-signs.json").read_text()).get("taps", {})
STANDS = json.loads((ROOT / "pipeline/cache/barkit/stands.json").read_text())
TOUCH = 0.012     # what two boxes may share: a label's edge, a mat's
FRONT, BACK = -0.29, 0.32     # the counter's edges across it, from its record's line


def things(c, z0, z1):
    """[(kind, u0, u1, v0, v1)] of the stands between two heights over the counter's floor, along it and across it"""
    a = math.radians(c["heading"])
    s, o, out = math.sin(a), math.cos(a), []
    for kind, x, y, z, h in STANDS:
        if not z0 <= z - c["z"] <= z1:
            continue
        dx, dy = x - c["x"], y - c["y"]
        along, away = dx * o - dy * s, dx * s + dy * o
        if abs(along) > c["length"] / 2 + 0.3 or abs(away) > 0.6:
            continue
        cx, _, cz, sx, _, sz = KINDS[kind]["box"]
        t = h - a
        ct, st = math.cos(t), math.sin(t)
        hx, hz = (sx * abs(ct) + sz * abs(st)) / 2, (sx * abs(st) + sz * abs(ct)) / 2
        u, v = along + cx * ct - cz * st, -away + cz * ct + cx * st     # (its own x along the counter, its -z to the customers)
        out.append((kind, u - hx, u + hx, v - hz, v + hz))
    return sorted(out, key=lambda r: r[1])


def main():
    bad = racks = 0

    def fault(*what):
        nonlocal bad
        bad += 1
        print(*what)

    def show(p):
        return p[0], [round(e, 2) for e in p[1:]]

    def meet(p, r):
        return min(p[2], r[2]) - max(p[1], r[1]) > TOUCH and min(p[4], r[4]) - max(p[3], r[3]) > TOUCH

    for b in BARS:
        for n, c in enumerate(b["counters"]):
            end = c["length"] / 2 + 0.01
            top = [p for p in things(c, c["top"] - 0.02, c["top"] + 0.02)] + [p for p in things(c, -0.02, 0.02) if p[0].startswith("bar-counter")]
            top += [("a beer tap", u - 0.075, u + 0.075, 0.0, 0.12) for i, u in TAPS.get(b["id"], []) if i == n]
            hung = things(c, 2.0, 2.6)
            racks += len(hung)
            for group, edges in ((sorted(top, key=lambda r: r[1]), True), (hung, False)):
                for i, p in enumerate(group):
                    if p[0] != "a beer tap" and (p[1] < -end or p[2] > end or (edges and (p[3] < FRONT or p[4] > BACK))):
                        fault(b["id"], n, "over the edge:", *show(p))
                    for r in group[i + 1:]:
                        if meet(p, r):
                            fault(b["id"], n, "meet:", *show(p), *show(r))
            if "-v" in sys.argv:
                print(b["id"], n, [(p[0].replace("drinks-", "").replace("bar-", ""), round(p[1], 2), round(p[2], 2)) for p in top + hung])
    print(f"{len(BARS)} bars, {racks} glass racks, {bad} faults")
    return bad


if __name__ == "__main__":
    sys.exit(1 if main() else 0)
