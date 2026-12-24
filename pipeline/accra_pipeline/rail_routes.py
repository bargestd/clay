"""Stage: the passenger trains' routes (src/rail/trains.ts) -> public/data/v1/rail/routes.json

    uv run python -m accra_pipeline.rail_routes            (after `osm` and `roads`)

Kobina, 30 Oct 2026: a train for the line from Tema to Accra Central, and, when told that the train he means (Pesa's
Link DMU, Ghana's unit 002) is standard gauge and runs on the Tema-Mpakadan line, "both lines": 002 from Tema Harbour
to Afienya as it really runs, and a second unit on the old 1,067 mm line from Accra Central to Tema.

A route is the shortest way along OSM's railways of its gauge between its two ends, resampled every STEP metres. Where
the roads stage lifted the track onto a bridge and its banks (railbridges.py; its records are in roads.pkl), a sample
carries the formation's height; elsewhere none, and the runtime takes the height from its own terrain, as the drawn
track does (it is draped). Stations: OSM's stations and stops within 150 m of the route, and the towns named in
TOWNS where OSM has no station, at the route's nearest point.

Layout (JSON, a few tens of kB gzipped): {"version": 1, "step": STEP, "routes": [{"id", "name", "gauge" (mm), "n",
  "x0", "y0" (m), "dx", "dy" (decimetres from the sample before), "up": [[first sample, [formation heights, cm]], ...],
  "stations": [[name, metres along]]}]}, positions in local metres, x east and y north.
"""
from __future__ import annotations

import heapq
import json
import pickle
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point

STEP = 4.0
ROOT = Path(__file__).resolve().parents[2]
STAGE = ROOT / "pipeline/cache/stage"
OUT = ROOT / "public/data/v1/rail/routes.json"

# id, name, gauge (mm), from, to (local metres: a station or a town; the route's ends are the railway's nearest nodes)
ROUTES = [
    ("accra-tema", "Accra Central - Tema", 1067, (995.0, -6755.0), (24767.0, 4699.0)),         # Accra, Community 1
    ("tema-afienya", "Tema Harbour - Afienya", 1435, (24580.0, 2334.0), (24920.0, 19303.0)),   # Tema Harbour, Afienya station
]
# towns the line serves where OSM has no station (the route's nearest point stands for it, within REACH metres)
TOWNS = {"tema-afienya": [], "accra-tema": []}
REACH = 2500.0
# stations our extract (6 Oct 2026) has wrong, from live OSM (the 19 Oct 2026 edit; docs/research/railways/03-stations.md
# 1.1): Ashaiman and Afienya added where they really are (before, the towns' centres stood in, 0.7 and 1.5 km off),
# Tema Fishing Harbour deleted. Kept here until the extract is cut again (docs/research/railways/README.md D1).
STATIONS_ADD = {"tema-afienya": [("Ashaiman", (23164.0, 8898.0)), ("Afienya", (24920.0, 19303.0))]}
STATIONS_DROP = {"Tema Fishing Harbour", "Tema Fishing Harbour Train Station"}       # (the extract names it the latter)


def graph(lines: list, gauge: int):
    """the railways of one gauge as a graph on OSM's node ids"""
    adj, pos = defaultdict(list), {}
    for kind, wid, t, xy, ids in lines:
        if kind != "railway" or t.get("railway") != "rail" or t.get("service") in ("yard", "siding", "spur"):
            continue
        g = t.get("gauge") or "1067"
        if str(gauge) not in g.split(";"):
            continue
        xy = np.asarray(xy, np.float64)
        for k, n in enumerate(ids):
            pos[int(n)] = xy[k]
        for k in range(len(ids) - 1):
            d = float(np.hypot(*(xy[k + 1] - xy[k])))
            adj[int(ids[k])].append((int(ids[k + 1]), d))
            adj[int(ids[k + 1])].append((int(ids[k]), d))
    return adj, pos


def shortest(adj, pos, a, b) -> np.ndarray:
    keys = np.array(list(pos.keys()))
    pts = np.array([pos[k] for k in keys])
    s = int(keys[np.argmin(np.hypot(*(pts - a).T))])
    g = int(keys[np.argmin(np.hypot(*(pts - b).T))])
    dist, prev, pq = {s: 0.0}, {}, [(0.0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == g:
            break
        if d > dist[u]:
            continue
        for v, w in adj[u]:
            if d + w < dist.get(v, 1e18):
                dist[v], prev[v] = d + w, u
                heapq.heappush(pq, (d + w, v))
    if g not in dist:
        raise SystemExit(f"no railway between {a} and {b}")
    path, n = [g], g
    while n != s:
        n = prev[n]
        path.append(n)
    return np.array([pos[n] for n in path[::-1]])


def lifted(chunks: dict) -> list:
    """the railway's bridge and bank records the roads stage laid (railbridges.py): (line, formation heights)"""
    out = []
    for tl in chunks.values():
        for r in tl.get("bridges", []):
            if isinstance(r, dict) and r.get("cls") == "rail":
                out.append((r["line"], np.asarray(r["z"], np.float64)))
    return out


def run() -> None:
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    with open(STAGE / "roads.pkl", "rb") as f:
        up = lifted(pickle.load(f)["chunks"])
    up_tree = shapely.STRtree([l for l, _ in up]) if up else None
    places = {}
    for _id, t, x, y in osm["points"]:
        if t.get("railway") in ("station", "halt", "stop") and t.get("name") and t["name"] not in STATIONS_DROP:
            places.setdefault(("rail", t["name"]), (x, y))
        elif t.get("place") and t.get("name"):
            places.setdefault(("town", t["name"]), (x, y))
    routes = []
    for rid, name, gauge, a, b in ROUTES:
        adj, pos = graph(osm["lines"], gauge)
        xy = shortest(adj, pos, np.array(a), np.array(b))
        line = LineString(xy)
        n = int(line.length // STEP) + 1
        s = np.linspace(0.0, line.length, n)
        pts = np.array([line.interpolate(v).coords[0] for v in s])
        # the formation where the track is up: from the record the sample lies on (within 1.5 m), along it
        z = np.full(n, np.nan)
        if up_tree is not None:
            for i, (x, y) in enumerate(pts):
                p = Point(x, y)
                for j in up_tree.query(p.buffer(1.5)):
                    rl, rz = up[j]
                    if rl.distance(p) > 1.5:
                        continue
                    cs = np.asarray(rl.coords)
                    d = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(cs, axis=0).T))])
                    z[i] = float(np.interp(rl.project(p), d, rz))
                    break
        runs, i = [], 0
        while i < n:
            if np.isnan(z[i]):
                i += 1
                continue
            j = i
            while j < n and not np.isnan(z[j]):
                j += 1
            runs.append([i, [int(round(v * 100)) for v in z[i:j]]])
            i = j
        # stations on the route, and the towns that stand for missing ones
        stations = []
        for (kind, nm), (x, y) in places.items():
            want = kind == "rail" or nm in TOWNS.get(rid, [])
            if not want:
                continue
            d = line.distance(Point(x, y))
            if (kind == "rail" and d < 150.0) or (kind == "town" and d < REACH):
                stations.append([nm, round(float(line.project(Point(x, y))), 1)])
        for nm, (x, y) in STATIONS_ADD.get(rid, []):
            if line.distance(Point(x, y)) < 150.0 and all(v[0] != nm for v in stations):
                stations.append([nm, round(float(line.project(Point(x, y))), 1)])
        stations.sort(key=lambda v: v[1])
        # the ends are stations whatever OSM calls them
        if not stations or stations[0][1] > 60.0:
            stations.insert(0, [name.split(" - ")[0], 0.0])
        if stations[-1][1] < line.length - 60.0:
            stations.append([name.split(" - ")[1], round(float(line.length), 1)])
        dm = np.round(pts * 10).astype(np.int64)
        routes.append({"id": rid, "name": name, "gauge": gauge, "n": n, "x0": float(dm[0, 0]) / 10, "y0": float(dm[0, 1]) / 10,
                       "dx": np.diff(dm[:, 0]).tolist(), "dy": np.diff(dm[:, 1]).tolist(), "up": runs, "stations": stations})
        print(f"  {rid}: {line.length / 1000:.2f} km, {n} samples, {sum(len(r[1]) for r in runs)} up on bridges and banks, "
              f"stations {', '.join(f'{nm} {v / 1000:.1f}' for nm, v in stations)}", file=sys.stderr)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"version": 1, "step": STEP, "routes": routes}, separators=(",", ":")))
    print(f"rail routes: {OUT.relative_to(ROOT)} {OUT.stat().st_size / 1024:.0f} kB", file=sys.stderr)


if __name__ == "__main__":
    run()
