"""Stage: names -> public/data/v1/names.json (detailed names for labels, the "where am I" line and Fly-to search).

places.json (overview stage) keeps the areas, neighbourhoods and landmarks. This adds what people in Accra navigate by:
  - junctions and trotro stops (bus stops with the same name within 600 m become one label: "Spanner", "Shiashie",
    "Mallam Junction"), named traffic signals and motorway junctions;
  - localities, villages and hamlets, named estates (residential landuse) and commercial / industrial districts;
  - public places: schools and colleges, places of worship, hospitals and clinics, markets, hotels, malls, government
    offices, police and fire stations, post offices, parks, sports grounds, stations and lorry parks;
  - street names: named roads merged by name, label anchors along them (position and direction), and simplified
    centrelines for "on which road am I".
Commercial points (banks, fuel, restaurants, shops) stay out: brand names on the map wait for the signage decision
(PLAN risk 18).

  cd pipeline && uv run python -m accra_pipeline.names         (~20 s; reads cache/stage/osm.pkl only)
"""
from __future__ import annotations

import json
import math
import pickle
import sys
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, MultiLineString

from .fetch import CACHE
from .frame import RING, in_detail, in_region

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools/fuel"))
from companies import in_the_city  # noqa: E402  (fuel companies go by the city's own names)

ROOT = CACHE.parent.parent
OUT = ROOT / "public" / "data" / "v1" / "names.json"

# label categories (src/ui/labels.ts NAME_CATS mirrors this order)
CATS = ["locality", "estate", "junction", "stop", "school", "worship", "health", "market", "hotel", "mall", "civic",
        "park", "sport", "station", "building", "district"]
C = {k: i for i, k in enumerate(CATS)}

ROAD_CLASS = {"motorway": 0, "trunk": 0, "motorway_link": 1, "trunk_link": 1, "primary": 1, "primary_link": 2,
              "secondary": 2, "secondary_link": 3, "tertiary": 3, "tertiary_link": 4, "unclassified": 4,
              "residential": 4, "living_street": 5, "service": 5, "pedestrian": 5, "footway": 6, "path": 6}
ANCHOR_STEP = [700, 550, 450, 380, 320, 260, 220]          # metres between street-name labels, by class


def poi_cat(t: dict) -> int | None:
    am, sh, to, le, of = t.get("amenity"), t.get("shop"), t.get("tourism"), t.get("leisure"), t.get("office")
    if am in ("school", "kindergarten", "college", "university"):
        return C["school"]
    if am == "place_of_worship" or t.get("building") in ("church", "mosque", "cathedral", "chapel"):
        return C["worship"]
    if am in ("hospital", "clinic", "doctors") or t.get("building") == "hospital":
        return C["health"]
    if am == "marketplace":
        return C["market"]
    if to in ("hotel", "guest_house", "hostel", "motel"):
        return C["hotel"]
    if sh in ("mall", "department_store"):
        return C["mall"]
    if of == "government" or am in ("townhall", "courthouse", "police", "fire_station", "post_office", "library",
                                    "community_centre", "embassy") or t.get("office") == "diplomatic":
        return C["civic"]
    if le in ("park", "garden", "nature_reserve", "golf_course"):
        return C["park"]
    if le in ("stadium", "sports_centre", "pitch", "track"):
        return C["sport"]
    if am in ("bus_station", "taxi") or t.get("railway") in ("station", "halt") or t.get("public_transport") == "station":
        return C["station"]
    return None


def junction_name(t: dict) -> tuple[int, str] | None:
    n = (t.get("name") or "").strip()
    if not n or n.lower() in ("junction", "bus stop", "stop", "station", "bus station", "trotro station"):
        return None
    hw = t.get("highway")
    if hw in ("traffic_signals", "motorway_junction") or t.get("junction") or "junction" in n.lower():
        return C["junction"], n
    if hw == "bus_stop" or t.get("public_transport") in ("platform", "stop_position"):
        return C["stop"], n
    return None


def cluster(points: list, radius: float) -> list:
    """Same-name points within `radius` merge into one at their centroid (stops come in pairs, one each side)."""
    by = defaultdict(list)
    for name, cat, x, y in points:
        by[(name.lower(), cat)].append((name, x, y))
    out = []
    for (_, cat), pts in by.items():
        groups: list[list] = []
        for p in pts:
            for g in groups:
                gx = sum(q[1] for q in g) / len(g); gy = sum(q[2] for q in g) / len(g)
                if math.hypot(p[1] - gx, p[2] - gy) < radius:
                    g.append(p)
                    break
            else:
                groups.append([p])
        for g in groups:
            out.append((g[0][0], cat, sum(q[1] for q in g) / len(g), sum(q[2] for q in g) / len(g)))
    return out


def run() -> None:
    t0 = time.time()
    with open(CACHE / "stage" / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    with open(CACHE / "stage" / "overview.pkl", "rb") as f:
        known = {p["n"].lower() for p in pickle.load(f)["places"]}

    def inside(x, y):
        return in_detail(x, y)

    pts, juncs = [], []
    for nid, t, x, y in osm["points"]:
        name = (t.get("name") or "").strip()
        if not name or not inside(x, y):
            continue
        j = junction_name(t)
        if j:
            juncs.append((j[1], j[0], x, y))
            continue
        if t.get("place") in ("locality", "hamlet", "isolated_dwelling", "village", "square", "quarter", "neighbourhood") \
                and name.lower() not in known:
            pts.append((name, C["locality"], x, y))
            continue
        c = poi_cat(t)
        if c is not None and name.lower() not in known:
            pts.append((name, c, x, y))
    juncs = cluster(juncs, 600.0)
    # a stop that shares its name with a junction nearby is that junction
    jn = [(n.lower(), x, y) for n, c, x, y in juncs if c == C["junction"]]
    juncs = [j for j in juncs if j[1] == C["junction"] or
             not any(n == j[0].lower() or n == j[0].lower() + " junction" for n, x, y in jn if math.hypot(x - j[2], y - j[3]) < 700)]

    # named areas and buildings: estates and districts from landuse, public places from amenity polygons and buildings
    for key, t, geom in list(osm["areas"]) + list(osm["buildings"]):
        name = (t.get("name") or "").strip()
        if not name or geom.is_empty or name.lower() in known:
            continue
        c = poi_cat(t)
        if c is None and t.get("landuse") == "residential":
            c = C["estate"]
        if c is None and t.get("landuse") in ("commercial", "industrial", "military", "retail"):
            c = C["district"]          # labelled, but never "where you are" (often a company's name)
        if c is None and t.get("building") and (t.get("building") in ("commercial", "office", "apartments", "university",
                                                                       "government", "public", "hotel", "retail")
                                                 or t.get("office")):
            c = C["building"]
        if c is None:
            continue
        p = geom.representative_point()
        if inside(p.x, p.y):
            pts.append((name, c, p.x, p.y))
    pts = cluster(pts, 250.0)

    # ---- streets
    by_name: dict[str, list] = defaultdict(list)
    cls_of: dict[str, int] = {}
    ref_of: dict[str, str] = {}
    links_only: dict[str, bool] = {}            # names carried only by ramps (an interchange's name): no street labels
    for wid, t, coords, nodes in osm["roads"]:
        name = (t.get("name") or "").strip()
        cl = ROAD_CLASS.get(t.get("highway"))
        if not name or cl is None or len(coords) < 2:
            continue
        c = np.asarray(coords)
        if not in_region(c[:, 0], c[:, 1]).any():
            continue
        by_name[name].append(LineString(c))
        cls_of[name] = min(cls_of.get(name, 9), cl)
        links_only[name] = links_only.get(name, True) and t.get("highway", "").endswith("_link")
        if t.get("ref") and cl <= 1:
            ref_of[name] = t["ref"].split(";")[0]
    roads = []
    nverts = 0
    for name, lines in by_name.items():
        merged = shapely.line_merge(MultiLineString(lines)) if len(lines) > 1 else lines[0]
        parts = list(getattr(merged, "geoms", [merged]))
        cl = cls_of[name]
        label = f"{name} ({ref_of[name]})" if name in ref_of and ref_of[name] not in name else name
        anchors, polys = [], []
        for ln in parts:
            if ln.length < 35:
                continue
            simp = ln.simplify(3.0)
            q = np.round(np.asarray(simp.coords)).astype(np.int64)
            flat = [int(q[0, 0]), int(q[0, 1])]
            for i in range(1, len(q)):
                flat += [int(q[i, 0] - q[i - 1, 0]), int(q[i, 1] - q[i - 1, 1])]
            polys.append(flat)
            nverts += len(q)
            step = ANCHOR_STEP[cl]
            n = max(1, int(ln.length // step))
            if ln.length < 90 or links_only[name]:
                continue
            for k in range(n):
                s = ln.length * (k + 0.5) / n
                a, b = ln.interpolate(max(0.0, s - 6)), ln.interpolate(min(ln.length, s + 6))
                p = ln.interpolate(s)
                ang = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
                anchors += [round(p.x), round(p.y), round(ang)]
        if polys:
            roads.append({"n": label, "c": cl, "a": anchors, "l": polys})
    roads.sort(key=lambda r: (r["c"], r["n"]))

    pts.sort(key=lambda p: (p[1], p[0]))
    out = {"v": 1, "cats": CATS,
           "pts": [[in_the_city(n), c, round(x), round(y)] for n, c, x, y in pts + juncs],
           "roads": roads}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    cnt = defaultdict(int)
    for n, c, x, y in pts + juncs:
        cnt[CATS[c]] += 1
    print(f"names: {len(pts) + len(juncs)} points {dict(cnt)}; {len(roads)} streets, {nverts} vertices, "
          f"{sum(len(r['a']) // 3 for r in roads)} street labels; {OUT.stat().st_size / 1e6:.2f} MB "
          f"in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
