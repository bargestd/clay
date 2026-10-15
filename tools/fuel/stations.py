"""Fuel stations -> src/fuel/stations.gen.ts (src/gen/fuel/kit.ts builds them; Kobina, 15 Oct 2026).

Every OSM `amenity=fuel` (point or area) inside the packed region becomes one station: its brand (GOIL, TotalEnergies,
Star Oil and Shell modelled from Street View, the rest on the generic kit with their colours), its canopy, its pump
islands and its price totem, all decided here once so the generation workers only read a row.

  canopy  an OSM `building=roof` or a footprint the typology calls a canopy (fuel, carport) near the point, else the
          best-shaped small footprint within reach; its oriented rectangle is the canopy and the footprint is left to
          the kit (the generic shells skip it). With none, a default canopy turned to the nearest road, moved off any
          building it would stand in, or no canopy at all (a totem and pumps only) if it fits nowhere.
  islands rows across the canopy's depth, islands along its length, from its size.
  totem   at the edge of the plot nearest the road, beside the canopy's end nearer the road's approach.

Run from pipeline/:  PYTHONPATH=. uv run python ../tools/fuel/stations.py
"""
from __future__ import annotations

import json
import math
import pickle
import sys
from pathlib import Path

import numpy as np
import osmium
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.frame import detail_lonlat_bounds, in_region, to_local  # noqa: E402

STAGE = ROOT / "pipeline/cache/stage"
PBF = ROOT / "pipeline/cache/osm/ghana-261006.osm.pbf"
OUT = ROOT / "src/fuel/stations.gen.ts"
SRC = {0: "w", 1: "r", 2: "ob", 3: "p"}
TYP_FUEL, TYP_CARPORT = 21, 22

# brand keys: the four modelled kits, then the generic kit's liveries (src/fuel/brands.ts)
BRANDS = [
    ("goil", ["goil", "ghana oil"]), ("total", ["totalenergies", "total"]), ("star", ["star oil", "staroil", "star-oil"]),
    ("shell", ["shell", "vivo energy"]), ("puma", ["puma"]), ("allied", ["allied"]), ("engen", ["engen"]),
    ("frimps", ["frimps"]), ("petrosol", ["petrosol"]), ("goodness", ["goodness"]), ("topoil", ["top oil"]),
    ("pacific", ["pacific"]), ("glory", ["glory oil"]), ("fraga", ["fraga"]), ("zen", ["zen petroleum", "zen"]),
    ("gulf", ["gulf"]), ("unionoil", ["union oil"]), ("lucky", ["lucky oil"]), ("benab", ["benab"]),
    ("compass", ["compass oleum"]), ("agapet", ["agapet"]), ("infin", ["infin"]), ("maxxon", ["maxxon"]),
    ("nasona", ["nasona"]), ("apoil", ["ap oil"]), ("petrobay", ["petrobay"]), ("crown", ["crown"]), ("radiance", ["radiance"]),
]
# road classes: half width of the carriageway (m) and how much a station prefers to face it
ROAD = {"motorway": (8, 6), "trunk": (7, 6), "primary": (6, 5), "secondary": (5, 4), "tertiary": (4, 3), "unclassified": (3, 1),
        "residential": (3, 1), "trunk_link": (3.5, 2), "primary_link": (3.5, 2), "secondary_link": (3, 2), "service": (2.5, 0.5)}


def brand_of(t: dict) -> str:
    s = " ".join(t.get(k, "") for k in ("brand", "name", "operator", "brand:wikidata")).lower()
    for key, pats in BRANDS:
        if any(p in s for p in pats):
            return key
    return "generic"


class Fuel(osmium.SimpleHandler):
    def __init__(self, box):
        super().__init__()
        self.box, self.out = box, []

    def node(self, n):
        if n.tags.get("amenity") == "fuel" and n.location.valid():
            self.add("n", n.id, n.location.lon, n.location.lat, dict(n.tags), None)

    def area(self, a):
        if a.tags.get("amenity") != "fuel":
            return
        try:
            ring = [(nd.lon, nd.lat) for nd in next(iter(a.outer_rings()))]
        except (StopIteration, osmium.InvalidLocationError):
            return
        lon = sum(p[0] for p in ring) / len(ring)
        lat = sum(p[1] for p in ring) / len(ring)
        self.add("w" if a.from_way() else "r", a.orig_id(), lon, lat, dict(a.tags), ring)

    def add(self, kind, oid, lon, lat, tags, ring):
        b = self.box
        if b[0] <= lon <= b[2] and b[1] <= lat <= b[3]:
            self.out.append((kind, oid, lon, lat, tags, ring))


def obb(poly: Polygon):
    """centre, length (long side), depth, bearing of the long side (degrees from north, 0..180)"""
    r = poly.minimum_rotated_rectangle
    c = np.array(r.exterior.coords)[:4]
    e1, e2 = c[1] - c[0], c[2] - c[1]
    a, b = (e1, e2) if np.hypot(*e1) >= np.hypot(*e2) else (e2, e1)
    L, D = float(np.hypot(*a)), float(np.hypot(*b))
    brg = math.degrees(math.atan2(a[0], a[1])) % 180
    cx, cy = r.centroid.x, r.centroid.y
    return cx, cy, L, D, brg, r.area


def rect(cx, cy, L, D, brg) -> Polygon:
    t = math.radians(brg)
    ux, uy = math.sin(t), math.cos(t)          # along the long side
    nx, ny = uy, -ux                           # across
    pts = [(cx + sx * ux * L / 2 + sy * nx * D / 2, cy + sx * uy * L / 2 + sy * ny * D / 2) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return Polygon(pts)


# brands whose islands stand across the canopy, and those with entry and exit signs (src/fuel/brands.ts)
ACROSS = {"goil"}
SIGNS = {"goil"}
# brands whose canopies stand at one height whatever the footprint says (GOIL's: 4.2 m to the soffit, measured on a
# photograph against the horizon and the dispensers)
SOFFIT = {"goil": 4.2}
# the totems' widths (m) where wider than 2 m with their margin (GOIL's blade)
TOTEM_W = {"goil": 2.5}


def main() -> None:
    lb = detail_lonlat_bounds(margin_m=0.0)
    h = Fuel(lb)
    h.apply_file(str(PBF), locations=True)
    print(len(h.out), "fuel stations in the extract's box", flush=True)

    osm = pickle.load(open(STAGE / "osm.pkl", "rb"))
    roof_ids = {k for k, t, _ in osm["buildings"] if t.get("building") in ("roof", "canopy")} | \
               {k for k, t, _ in osm.get("parts", []) if t.get("building:part") == "roof"}
    roads, rclass = [], []
    for _, t, xy, *_ in osm["roads"]:
        hw = t.get("highway")
        if hw in ROAD and len(xy) >= 2:
            roads.append(LineString(xy)); rclass.append(hw)
    rtree = STRtree(roads)
    del osm
    print(len(roads), "roads", flush=True)

    bt = pickle.load(open(STAGE / "buildings_t.pkl", "rb"))["buildings"]
    polys = [b["poly"] for b in bt]
    btree = STRtree(polys)
    print(len(bt), "footprints", flush=True)

    rows, used = [], set()
    stats = {"fp": 0, "placed": 0, "nocanopy": 0, "outside": 0}
    for kind, oid, lon, lat, tags, ring in h.out:
        x, y = to_local(lon, lat)
        if not in_region(x, y):
            stats["outside"] += 1
            continue
        sid = f"{kind}{oid}"
        brand = brand_of(tags)
        p = Point(x, y)
        site = Polygon([to_local(*q) for q in ring]) if ring and len(ring) >= 4 else None
        # the road it faces: the best class within 60 m, nearest first
        best_r, best_rs = None, -1e9
        for i in rtree.query(p.buffer(60)):
            d = roads[i].distance(p)
            s = ROAD[rclass[i]][1] * 10 - d
            if s > best_rs:
                best_r, best_rs = i, s
        road = roads[best_r] if best_r is not None else None
        # the canopy footprint
        cand = []
        reach = site.buffer(5) if site is not None else p.buffer(45)
        for i in btree.query(reach):
            if i in used:
                continue
            b = bt[i]
            fid = SRC[b["src"]] + str(b["key"]) if b["src"] != 2 else f"ob@{b['cx']:.1f},{b['cy']:.1f}"
            cx, cy, L, D, brg, ra = obb(b["poly"])
            area = b["poly"].area
            fill = area / max(ra, 1e-6)
            roofish = fid in roof_ids or b["typ"] in (TYP_FUEL, TYP_CARPORT)
            if not roofish and (area < 70 or area > 900 or L / max(D, 1) > 4 or fill < 0.8 or b["height"] > 10):
                continue
            if roofish and (area < 30 or area > 2500):
                continue
            d = b["poly"].distance(p)
            score = (60 if roofish else 0) - d - abs(area - 260) / 40
            if road is not None:
                score -= 0.3 * max(0.0, road.distance(Point(cx, cy)) - 25)
            cand.append((score, i, fid, cx, cy, L, D, brg, float(b["height"])))
        cand.sort(key=lambda c: -c[0])
        row = {"id": sid, "b": brand}
        nm = (tags.get("name") or tags.get("brand") or "").strip()
        if nm:
            row["n"] = nm
        if cand and cand[0][0] > -30:
            _, i, fid, cx, cy, L, D, brg, hgt = cand[0]
            used.add(i)
            row.update(fp=fid, x=round(cx, 1), y=round(cy, 1), L=round(L, 1), D=round(D, 1), h=round(brg, 1))
            row["H"] = round(min(6.0, max(4.6, hgt - 1.2)), 1) if hgt > 4 else 5.2
            if brand in SOFFIT:
                row["H"] = SOFFIT[brand]
            stats["fp"] += 1
        else:
            # a default canopy at the point, its long side along the road, moved off buildings
            brg = 0.0
            if road is not None:
                q = road.interpolate(road.project(p))
                q2 = road.interpolate(min(road.length, road.project(p) + 3))
                q1 = road.interpolate(max(0, road.project(p) - 3))
                brg = math.degrees(math.atan2(q2.x - q1.x, q2.y - q1.y)) % 180
            L, D = 16.0, 9.0
            placed = None
            for dx, dy in [(0, 0), (4, 0), (-4, 0), (0, 4), (0, -4), (6, 6), (-6, 6), (6, -6), (-6, -6)]:
                for (l, dd) in ((L, D), (12.0, 7.5)):
                    r = rect(x + dx, y + dy, l, dd, brg)
                    hit = any(polys[i].intersects(r) and polys[i].intersection(r).area > 4 for i in btree.query(r))
                    on_road = road is not None and road.distance(r.centroid) < ROAD[rclass[best_r]][0] + dd / 2 + 1
                    if not hit and not on_road:
                        placed = (x + dx, y + dy, l, dd)
                        break
                if placed:
                    break
            if placed:
                row.update(x=round(placed[0], 1), y=round(placed[1], 1), L=placed[2], D=placed[3], h=round(brg, 1), H=SOFFIT.get(brand, 5.2))
                stats["placed"] += 1
            else:
                row.update(x=round(x, 1), y=round(y, 1), L=0, D=0, h=round(brg, 1), H=5.2)
                stats["nocanopy"] += 1
        # footprints mostly under the canopy (a second outline of it, a booth under it), and small ones in the drive
        # through (within 5 m of the canopy, or between it and the road): left to the kit as well
        if row["L"] > 0:
            cr = rect(row["x"], row["y"], row["L"] + 2, row["D"] + 2, row["h"])
            near = rect(row["x"], row["y"], row["L"] + 10, row["D"] + 10, row["h"])
            if road is not None:
                q = road.interpolate(road.project(Point(row["x"], row["y"])))
                near = near.union(LineString([(row["x"], row["y"]), (q.x, q.y)]).buffer(5))
            fx = []
            for i in btree.query(near):
                b = bt[i]
                fid = SRC[b["src"]] + str(b["key"]) if b["src"] != 2 else f"ob@{b['cx']:.1f},{b['cy']:.1f}"
                if fid == row.get("fp") or b["poly"].area < 1:
                    continue
                under = b["poly"].intersection(cr).area > 0.5 * b["poly"].area
                # (only on the road's side of the canopy: a shop behind it stays)
                c0 = b["poly"].centroid
                front = road is None or ((c0.x - row["x"]) * (q.x - row["x"]) + (c0.y - row["y"]) * (q.y - row["y"])) > 0
                small = b["poly"].area < 90 and near.contains(c0) and b["height"] < 6 and front
                if under or small:
                    fx.append(fid)
                    used.add(i)
            if fx:
                row["fx"] = fx
        # islands: rows across the depth, islands along the length (GOIL's stand across the canopy, a line of them
        # along it with the cars between them, about 8.5 m apart)
        L, D = row["L"], row["D"]
        if L > 0:
            if brand in ACROSS:
                rows_n = 2 if D >= 18 else 1
                per = max(1, min(6, int(round(L / 8.5))))
            else:
                rows_n = 3 if D >= 15 else 2 if D >= 8.5 else 1
                per = max(1, min(4, int(round(L / 10.5))))
            row["i"] = [rows_n, per]
        # the totem: on the verge 3 m inside the carriageway's edge, beside the canopy's end along the road
        if road is not None:
            c = Point(row["x"], row["y"])
            sq = road.project(c)
            q = road.interpolate(sq)
            hw = ROAD[rclass[best_r]][0]
            vx, vy = c.x - q.x, c.y - q.y
            dv = math.hypot(vx, vy) or 1.0
            vx, vy = vx / dv, vy / dv
            q1, q2 = road.interpolate(max(0.0, sq - 3)), road.interpolate(min(road.length, sq + 3))
            tx_, ty_ = q2.x - q1.x, q2.y - q1.y
            tl = math.hypot(tx_, ty_) or 1.0
            tx_, ty_ = tx_ / tl, ty_ / tl
            # the canopy's half extent along the road
            t = math.radians(row["h"])
            ux, uy = math.sin(t), math.cos(t)
            half = abs(ux * tx_ + uy * ty_) * L / 2 + abs(uy * tx_ - ux * ty_) * D / 2 if L > 0 else 3.0
            spots = []
            for side in (1, -1):
                for lat in (half + 2.5, half + 6.0, 0.0):
                    spots.append((q.x + vx * (hw + 3.0) + tx_ * lat * side, q.y + vy * (hw + 3.0) + ty_ * lat * side))
            # (the sign's own rectangle, its width along the facing, with a metre round it, clear of every footprint)
            facing = round(math.degrees(math.atan2(-vx, -vy)) % 360, 0)
            tw = TOTEM_W.get(brand, 2.0)
            tp = None
            for sx, sy in spots:
                r = rect(sx, sy, tw + 2.0, 2.4, facing)
                if not any(polys[i].intersects(r) for i in btree.query(r)):
                    tp = (sx, sy)
                    break
            if tp:
                row["t"] = [round(tp[0], 1), round(tp[1], 1), facing]
            # the entry and exit signs (brands that have them): at the forecourt's edge by the road, beside the canopy's
            # ends, clear of buildings and of the totem; traffic keeps right, so the entry is the one it reaches first
            if brand in SIGNS:
                rx, ry = ty_, -tx_                        # the road's right, seen along its direction
                along = 1 if rx * vx + ry * vy > 0 else -1  # the near lane runs along +t when the station is on its right
                signs = []
                for kind, side in ((0, -along), (1, along)):
                    for lat in (max(half - 1.0, 2.0), half + 2.0, max(half - 4.0, 1.5)):
                        sx, sy = q.x + vx * (hw + 1.6) + tx_ * lat * side, q.y + vy * (hw + 1.6) + ty_ * lat * side
                        if tp and math.hypot(sx - tp[0], sy - tp[1]) < 3.5:
                            continue
                        r = rect(sx, sy, 0.72 + 1.6, 1.8, facing)
                        if any(polys[i].intersects(r) for i in btree.query(r)):
                            continue
                        signs.append([round(sx, 1), round(sy, 1), facing, kind])
                        break
                if signs:
                    row["e"] = signs
        rows.append(row)
    rows.sort(key=lambda r: (r["x"], r["y"]))
    print(stats, flush=True)
    from collections import Counter
    print(Counter(r["b"] for r in rows).most_common(12))
    body = ",\n".join("  " + json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in rows)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "// Generated by tools/fuel/stations.py from OpenStreetMap (amenity=fuel) and the building and road stages: do not edit\n"
        "// (per-station changes go in src/fuel/overrides.ts). id: OSM element; b: brand kit; n: name; fp: canopy footprint\n"
        "// left to the kit (fx: others mostly under the canopy); x, y: canopy centre (local m); L, D: canopy length and depth\n"
        "// (0: no canopy); h: bearing of its length (deg); H: soffit height (m); i: [island rows, islands per row]; t: totem\n"
        "// [x, y, facing deg]; e: entry and exit signs [x, y, facing deg, 0 entry | 1 exit].\n"
        "import type { StationRow } from './types';\n\n"
        f"export const STATIONS: StationRow[] = [\n{body},\n];\n")
    print(len(rows), "stations ->", OUT)


if __name__ == "__main__":
    main()
