"""Road surfaces against a reference: run the roads stage up to its way index (the surface calls, about 2 minutes), then
compare public/data/v1/ways.json with a reference copy (the first city's, before the east), way by way.

  cd pipeline && uv run python ../tools/east/surfcheck.py ../public/data/v1-first/ways.json

Prints how many of the reference's ways keep their surface, where the ones that changed lie, and how many keep their
paved probability to the percent. The stage writes ways.json and stops before anything else.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path.cwd()))
from accra_pipeline import roads  # noqa: E402


class _Stop(Exception):
    pass


def main(ref: str) -> None:
    write = roads.write_way_index

    def stop_after(ways):
        write(ways)
        raise _Stop()

    roads.write_way_index = stop_after
    try:
        roads.run()
    except _Stop:
        pass
    new = json.loads((roads.CACHE.parent.parent / "public" / "data" / "v1" / "ways.json").read_text())["ways"]
    old = {r[0]: r for r in json.loads(Path(ref).read_text())["ways"]}
    same, changed, dp = 0, [], []
    for r in new:
        o = old.get(r[0])
        if o is None:
            continue
        if o[3] == r[3]:
            same += 1
        else:
            changed.append((r[0], o[3], r[3], r[6][0], r[6][1]))
        if r[4] == 1 and o[4] == 1:
            dp.append(r[5] - o[5])
    dp = np.array(dp)
    print(f"{same} of {same + len(changed)} reference ways keep their surface; paved probability unchanged for "
          f"{(dp == 0).mean():.1%} of the classified ones (largest change {np.abs(dp).max() if len(dp) else 0} points)")
    for wid, a, b, x, y in changed[:40]:
        print(f"  way {wid}: material {a} -> {b} at ({x}, {y})")


if __name__ == "__main__":
    main(sys.argv[1])
