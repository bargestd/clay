"""Look-only Street View viewpoints for a route street's reference pass: for every building in the street's inventory
(docs/hero/<street>/inventory.json) that stands near the street's own carriageways and is tall enough or named, the
nearest point on those carriageways (where the Street View car drove) and the heading, pitch and field of view that
frame it. Writes a points file for tools/hero/routes/svbatch.mjs (or tools/roads/svlook.mjs --points=).

  cd pipeline
  uv run python ../tools/hero/routes/refpoints.py kn-avenue --road="Kwame Nkrumah Avenue" --front=45 --min-h=7 OUT.json
options: --front=M (footprint within M metres of the road, default 45), --min-h=M (default 7; named buildings always),
         --clip=lat0,lon0,lat1,lon1 (only road inside the box)
"""
from __future__ import annotations

import json
import math
import pickle
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "pipeline"))
import shapely  # noqa: E402
from shapely.geometry import LineString, Point, box  # noqa: E402

from accra_pipeline.frame import to_local, to_lonlat  # noqa: E402


def main() -> None:
    pos = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    street, out = pos[0], pos[1]
    wants = opts["road"].split("|")
    front = float(opts.get("front", 45))
    min_h = float(opts.get("min-h", 7))
    osm = pickle.load(open(ROOT / "pipeline/cache/stage/osm.pkl", "rb"))
    lines = []
    for _, t, c, *_ in osm["roads"]:
        refs = (t.get("ref") or "").split(";")
        if len(c) > 1 and any(w in refs or t.get("name") == w for w in wants):
            lines.append(LineString(c))
    if "clip" in opts:
        la0, lo0, la1, lo1 = map(float, opts["clip"].split(","))
        x0, y0 = to_local(lo0, la0)
        x1, y1 = to_local(lo1, la1)
        clip = box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
        lines = [g for ln in lines for g in getattr(ln.intersection(clip), "geoms", [ln.intersection(clip)]) if not g.is_empty and g.length > 1]
    road = shapely.union_all(lines)
    bt = pickle.load(open(ROOT / "pipeline/cache/stage/buildings_t.pkl", "rb"))["buildings"]
    inv = json.load(open(ROOT / "docs/hero" / street / "inventory.json"))
    polys = {}
    for b in bt:
        sid = {0: "w", 1: "r", 3: "p"}.get(b["src"], "") + str(b["key"]) if b["src"] != 2 else f"ob@{b['cx']:.1f},{b['cy']:.1f}"
        polys[sid] = b["poly"]
    pts = []
    for r in inv["buildings"]:
        named = bool(r["name"] or r["pois"])
        if r["height"] < min_h and not named:
            continue
        poly = polys.get(r["id"])
        if poly is None:
            continue
        d = poly.distance(road)
        if d > front:
            continue
        c = Point(r["x"], r["y"])
        # nearest road point to the footprint, then stand back along the road so the whole front fits
        p = shapely.ops.nearest_points(road, poly)[0]
        dist = max(6.0, c.distance(p))
        w = max(r["obb"])
        heading = (math.degrees(math.atan2(c.x - p.x, c.y - p.y)) + 360) % 360
        pitch = max(0, min(30, math.degrees(math.atan2(r["height"] * 0.45, dist))))
        fov = max(50, min(110, 2 * math.degrees(math.atan2(max(w, r["height"]) * 0.6, dist))))
        key = f"{r['n']:04d}-{r['id'].replace('@', '_').replace(',', '_')}"
        meta = {"id": r["id"], "h": r["height"], "typ": r["typ"], "name": r["name"], "pois": r["pois"], "d_road": round(d, 1)}
        lon, lat = to_lonlat(p.x, p.y)
        pts.append({"key": key, "lat": round(lat, 6), "lon": round(lon, 6), "heading": round(heading), "pitch": round(pitch),
                    "fov": round(fov), **meta})
        # and an oblique view from further along the road, so the whole front and its height read
        ln = min(lines, key=lambda g: g.distance(p))
        s0 = ln.project(p)
        back = max(30.0, w * 0.9)
        s1 = s0 + back if s0 + back <= ln.length else s0 - back
        if 0 <= s1 <= ln.length:
            q = ln.interpolate(s1)
            dq = c.distance(q)
            lon, lat = to_lonlat(q.x, q.y)
            pts.append({"key": key + "-far", "lat": round(lat, 6), "lon": round(lon, 6),
                        "heading": round((math.degrees(math.atan2(c.x - q.x, c.y - q.y)) + 360) % 360),
                        "pitch": round(max(0, min(25, math.degrees(math.atan2(r["height"] * 0.45, dq))))),
                        "fov": round(max(45, min(90, 2 * math.degrees(math.atan2(max(w, r["height"]) * 0.6, dq))))), **meta})
    json.dump(pts, open(out, "w"), indent=0)
    print(f"{street}: {len(pts)} viewpoints -> {out}")


if __name__ == "__main__":
    import shapely.ops  # noqa: F401
    main()
