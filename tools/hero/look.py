"""Street View viewpoints aimed at buildings, for the reference pass (look only; nothing is saved).
For each building id (as in docs/hero/<street>/inventory.json): the nearest point on a road on up to four sides,
with the heading, pitch and field of view that frame the building from there.

  cd pipeline
  uv run python ../tools/hero/look.py airport-city w400795311 w343681373
  uv run python ../tools/hero/look.py airport-city --top=20        (the 20 tallest in the inventory)
"""
from __future__ import annotations

import json
import math
import pickle
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import shapely  # noqa: E402
from shapely.geometry import LineString, Point  # noqa: E402

from accra_pipeline.frame import to_lonlat  # noqa: E402

ROADS = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "service", "living_street",
         "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"}


def main() -> None:
    street = sys.argv[1]
    args = [a for a in sys.argv[2:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in sys.argv[2:] if a.startswith("--") and "=" in a)
    inv = json.load(open(ROOT / "docs/hero" / street / "inventory.json"))
    rows = {r["id"]: r for r in inv["buildings"]}
    ids = args or [r["id"] for r in inv["buildings"][: int(opts.get("top", 10))]]
    osm = pickle.load(open(ROOT / "pipeline/cache/stage/osm.pkl", "rb"))
    lines = [LineString(c) for _, t, c, *_ in osm["roads"] if t.get("highway") in ROADS and len(c) > 1]
    tree = shapely.STRtree(lines)
    for bid in ids:
        r = rows[bid]
        c = Point(r["x"], r["y"])
        width = max(r["obb"])
        near = tree.query(c.buffer(220))
        best = {}
        for i in near:
            ln = lines[i]
            # sample the road every 8 m, keep the nearest sample per side (N, E, S, W of the building)
            n = max(2, int(ln.length / 8))
            for k in range(n + 1):
                p = ln.interpolate(k / n, normalized=True)
                dx, dy = p.x - c.x, p.y - c.y
                d = math.hypot(dx, dy)
                if d < width * 0.45 + 8:
                    continue
                side = "NESW"[int(((math.degrees(math.atan2(dx, dy)) + 45) % 360) // 90)]
                if side not in best or d < best[side][0]:
                    best[side] = (d, p.x, p.y)
        print(f"\n## {bid} {r['name'] or ''}  h {r['height']} m ({r['hsrc']}), {r['typ']}, OBB {r['obb'][0]} x {r['obb'][1]} m")
        for side, (d, x, y) in sorted(best.items()):
            lon, lat = to_lonlat(x, y)
            heading = (math.degrees(math.atan2(c.x - x, c.y - y)) + 360) % 360
            pitch = max(0, min(35, math.degrees(math.atan2(r["height"] * 0.45, d))))
            fov = max(35, min(100, 2 * math.degrees(math.atan2(max(width, r["height"]) * 0.65, d))))
            print(f"- {side} {d:.0f} m: https://www.google.com/maps/@?api=1&map_action=pano&viewpoint={lat:.6f},{lon:.6f}"
                  f"&heading={heading:.0f}&pitch={pitch:.0f}&fov={fov:.0f}")


if __name__ == "__main__":
    main()
