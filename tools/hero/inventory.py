"""Building inventory for a hero street or district: every shipped building in an area (a lat/lon box, or a buffer
around the roads with a given name or ref), with its OSM tags, final height and source, type guess, footprint size and
look-only links for the reference pass. Writes docs/hero/<name>/inventory.{json,md}.

  cd pipeline
  uv run python ../tools/hero/inventory.py airport-city --box=5.5975,-0.1830,5.6085,-0.1690
  uv run python ../tools/hero/inventory.py n1 --road=N1 --buffer=60
  uv run python ../tools/hero/inventory.py airport-north --road="Liberation Road" --buffer=180 --clip=5.6055,-0.1850,5.6260,-0.1680 --circle=5.6233,-0.1755,420
  several roads: --road="Ring Road Central|Ring Road East"
  options: --min-h=0 (skip buildings lower than this, m)  --named (only named or tagged-height buildings)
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
from shapely.geometry import LineString, box  # noqa: E402

from accra_pipeline.frame import to_local, to_lonlat  # noqa: E402

STAGE = ROOT / "pipeline/cache/stage"
SRC = {0: "w", 1: "r", 2: "ob", 3: "p"}  # pack source codes (common.py SRC_*): way, relation, Open Buildings, part
TYP = ["unknown", "compound", "bungalow", "villa", "block", "mixed", "unfinished", "kiosk", "hut", "shed", "warehouse", "church",
       "mosque", "school", "hospital", "hotel", "tower", "midrise", "retail", "civic", "market", "fuel", "carport", "construction",
       "stadium", "transport"]
HSRC = ["osm_height", "osm_levels", "open_buildings_2_5d", "type_guess"]


def main() -> None:
    args = dict(a[2:].split("=", 1) if "=" in a else (a[2:], "1") for a in sys.argv[2:] if a.startswith("--"))
    name = sys.argv[1]
    osm = pickle.load(open(STAGE / "osm.pkl", "rb"))
    tags = {}
    for key, t, _ in osm["buildings"]:
        tags[key] = t
    for key, t, _ in osm["parts"]:
        tags["p" + key[1:]] = t

    if "box" in args:
        la0, lo0, la1, lo1 = map(float, args["box"].split(","))
        x0, y0 = to_local(lo0, la0)
        x1, y1 = to_local(lo1, la1)
        area = box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
        desc = f"box {args['box']}"
    elif "road" in args:
        want = args["road"]
        wants = want.split("|")                         # several roads: --road="Ring Road Central|Ring Road East"
        buf = float(args.get("buffer", 60))
        lines = []
        for _, t, coords, *_ in osm["roads"]:
            refs = (t.get("ref") or "").split(";")
            if any(w in refs or t.get("name") == w for w in wants):
                lines.append(LineString(coords))
        if not lines:
            sys.exit(f"no road with ref or name {want!r}")
        area = shapely.union_all([ln.buffer(buf) for ln in lines])
        desc = f"{len(lines)} ways with ref/name {want}, buffer {buf:g} m"
        if "clip" in args:
            la0, lo0, la1, lo1 = map(float, args["clip"].split(","))
            x0, y0 = to_local(lo0, la0)
            x1, y1 = to_local(lo1, la1)
            area = area.intersection(box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))
            desc += f", clipped to {args['clip']}"
    else:
        area = None
    if "circle" in args:
        # --circle=lat,lon,r adds a disc (e.g. around an interchange)
        la, lo, r = map(float, args["circle"].split(","))
        cx, cy = to_local(lo, la)
        disc = shapely.Point(cx, cy).buffer(r)
        area = disc if area is None else area.union(disc)
        desc = (desc + " + " if area is not disc else "") + f"disc {r:g} m at {la},{lo}"
    if area is None:
        sys.exit("give --box=lat0,lon0,lat1,lon1, --road=REF or --circle=lat,lon,r")

    # named OSM points (offices, banks, shops, hotels) inside or within 4 m of a footprint help identify buildings
    pts = [(t.get("name"), shapely.Point(x, y)) for _, t, x, y in osm["points"] if t.get("name")]
    for key, t, geom in osm["areas"]:
        if t.get("name") and geom is not None and not geom.is_empty and geom.area < 20000:
            pts.append((t["name"], geom.representative_point()))
    ptree = shapely.STRtree([p for _, p in pts]) if pts else None
    min_h = float(args.get("min-h", 0))
    bt = pickle.load(open(STAGE / "buildings_t.pkl", "rb"))["buildings"]
    polys = [b["poly"] for b in bt]
    tree = shapely.STRtree(polys)
    hits = tree.query(area, predicate="intersects")
    rows = []
    for i in hits:
        b = bt[i]
        if b["height"] < min_h:
            continue
        # Open Buildings footprints carry no id in the packs: specs name them by centroid (src/gen/hero/chunk.ts)
        sid = SRC[b["src"]] + str(b["key"]) if b["src"] != 2 else f"ob@{b['cx']:.1f},{b['cy']:.1f}"
        t = tags.get(sid, {}) if b["src"] != 2 else {}
        if "named" in args and not (t.get("name") or t.get("height") or t.get("building:levels")):
            continue
        lon, lat = to_lonlat(b["cx"], b["cy"])
        p = b["poly"]
        mrr = p.minimum_rotated_rectangle
        ex = list(mrr.exterior.coords)
        sides = sorted(math.dist(ex[k], ex[k + 1]) for k in range(2))
        pois = sorted({pts[j][0] for j in ptree.query(p.buffer(4.0), predicate="intersects")}) if ptree is not None else []
        rows.append({
            "id": sid, "name": t.get("name") or b.get("name"), "pois": pois, "lat": round(lat, 6), "lon": round(lon, 6),
            "x": round(b["cx"], 1), "y": round(b["cy"], 1),
            "height": round(float(b["height"]), 1), "hsrc": HSRC[b["hsrc"]] if b.get("hsrc") is not None else None,
            "levels": b.get("levels"), "levels_est": b.get("levels_est"), "typ": TYP[b["typ"]],
            "area": round(p.area), "verts": len(p.exterior.coords) - 1, "holes": len(p.interiors),
            "obb": [round(sides[1], 1), round(sides[0], 1)],
            "tags": {k: v for k, v in t.items() if k not in ("source",)},
            "sat": f"https://www.google.com/maps/@{lat:.6f},{lon:.6f},80m/data=!3m1!1e3",
            "pano": f"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint={lat:.6f},{lon:.6f}",
        })
    rows.sort(key=lambda r: -r["height"])
    for k, r in enumerate(rows):
        r["n"] = k + 1
    out = ROOT / "docs/hero" / name
    out.mkdir(parents=True, exist_ok=True)
    json.dump({"name": name, "area": desc, "count": len(rows), "buildings": rows}, open(out / "inventory.json", "w"), indent=1)
    with open(out / "inventory.md", "w") as f:
        f.write(f"# Inventory: {name}\n\nGenerated by `tools/hero/inventory.py` ({desc}, min height {min_h:g} m). "
                f"{len(rows)} buildings, tallest first. Links are for looking only.\n\n")
        f.write("| # | id | name (OSM points inside) | h (m) | source | levels | type | area m² | OBB m | verts | tags | look |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n")
        for r in rows:
            tg = ", ".join(f"{k}={v}" for k, v in r["tags"].items() if k not in ("name",))[:120]
            nm = (r['name'] or '') + (f" ({'; '.join(r['pois'])})" if r['pois'] else '')
            f.write(f"| {r['n']} | {r['id']} | {nm} | {r['height']} | {r['hsrc']} | {r['levels'] or ''} | {r['typ']} | {r['area']} | "
                    f"{r['obb'][0]} × {r['obb'][1]} | {r['verts']} | {tg} | [sat]({r['sat']}) [pano]({r['pano']}) |\n")
    print(f"{name}: {len(rows)} buildings -> {out.relative_to(ROOT)}/inventory.{{json,md}}")


if __name__ == "__main__":
    main()
