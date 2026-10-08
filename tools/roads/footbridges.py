"""Footbridge sites from OSM -> src/roads/footbridges.gen.ts (placements for the procedural footbridges, src/roads/footbridge.ts).

  cd pipeline && uv run python ../tools/roads/footbridges.py

A site is a chain of connected footway bridges (the main span plus its approach decks) at least 25 m long that crosses a
road. For each: the walkway path relative to the main span's centre, the carriageways under it (intervals along the path,
for the piers), the stairs at the ends (from the OSM steps that meet them, else down along the road), and a design:
"arch" (the steel bowstring arch of Shiashie and Spanner) or "girder" (the N1's concrete girders with mesh railings).
Kobina can move, turn, stretch and restyle each one in the toolbox; those edits live in public/edits/city-edits.json.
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
import shapely  # noqa: E402
from shapely.geometry import LineString, Point  # noqa: E402

from accra_pipeline.frame import DETAIL  # noqa: E402

FOOT = {"footway", "path", "pedestrian", "cycleway", "steps", "corridor"}
VEHICLE = {"motorway": 3.6, "trunk": 3.5, "primary": 3.4, "secondary": 3.3, "tertiary": 3.2, "motorway_link": 3.6,
           "trunk_link": 3.5, "primary_link": 3.4, "secondary_link": 3.3, "tertiary_link": 3.2, "unclassified": 3.0,
           "residential": 2.9, "service": 2.8, "living_street": 2.8, "busway": 3.5}
ARCH = {647531074, 413842865}          # Shiashie, Spanner: the steel bowstring arch (Street View look, 2016-2024)
MAJOR = {"motorway", "trunk", "primary", "secondary", "motorway_link", "trunk_link", "primary_link"}


def width_of(t: dict) -> float:
    try:
        return float(str(t.get("width", "")).split()[0])
    except (ValueError, IndexError):
        pass
    oneway = t.get("oneway") in ("yes", "1", "-1") or t.get("junction") == "roundabout"
    try:
        lanes = int(str(t.get("lanes", "")).split(";")[0])
    except ValueError:
        lanes = 1 if oneway else 2
        if t.get("highway") in ("motorway", "trunk") and oneway:
            lanes = 3
    return lanes * VEHICLE.get(t.get("highway"), 3.0) + 0.6


def main() -> None:
    osm = pickle.load(open(ROOT / "pipeline/cache/stage/osm.pkl", "rb"))
    roads = osm["roads"]
    bridges = [(wid, t, c, n) for wid, t, c, n in roads
               if t.get("bridge") in ("yes", "viaduct") and t.get("highway") in FOOT and t.get("highway") != "steps" and len(c) > 1]
    steps = [(wid, t, c, n) for wid, t, c, n in roads if t.get("highway") == "steps" and len(c) > 1]
    vehicles = [(wid, t, LineString(c)) for wid, t, c, n in roads if t.get("highway") in VEHICLE and t.get("bridge") not in ("yes", "viaduct")
                and t.get("tunnel") not in ("yes",) and len(c) > 1]
    vtree = shapely.STRtree([v[2] for v in vehicles])
    # road bridges: a footway bridge running beside one is that bridge's sidewalk, not a footbridge
    vbridges = [LineString(c) for wid, t, c, n in roads if t.get("highway") in VEHICLE and t.get("bridge") in ("yes", "viaduct") and len(c) > 1]
    vbtree = shapely.STRtree(vbridges) if vbridges else None
    by_node = defaultdict(list)
    for k, (wid, t, c, n) in enumerate(bridges):
        by_node[int(n[0])].append(k)
        by_node[int(n[-1])].append(k)
    steps_at = defaultdict(list)
    for wid, t, c, n in steps:
        steps_at[int(n[0])].append((c, False))
        steps_at[int(n[-1])].append((c, True))
    seen, sites = set(), []
    for k0 in range(len(bridges)):
        if k0 in seen:
            continue
        comp, stack = [], [k0]
        seen.add(k0)
        while stack:
            k = stack.pop()
            comp.append(k)
            for end in (int(bridges[k][3][0]), int(bridges[k][3][-1])):
                for j in by_node[end]:
                    if j not in seen:
                        seen.add(j); stack.append(j)
        # chain the component into one path (longest simple chain from an end)
        pts = chain(comp, bridges)
        if pts is None:
            continue
        line = LineString(pts)
        mid = line.interpolate(0.5, normalized=True)
        if line.length < 25 or not (DETAIL[0] <= mid.x < DETAIL[2] and DETAIL[1] <= mid.y < DETAIL[3]):
            continue
        if vbtree is not None and sidepath(line, vbridges, vbtree):
            continue
        # carriageways under the path: intervals along it
        crossings = []
        for j in vtree.query(line, predicate="intersects"):
            wid, t, vl = vehicles[j]
            inter = line.intersection(vl)
            for p in getattr(inter, "geoms", [inter]):
                if p.geom_type != "Point":
                    continue
                s = line.project(p)
                a = line.interpolate(max(0, s - 1)); b = line.interpolate(min(line.length, s + 1))
                pa = vl.interpolate(max(0, vl.project(p) - 1)); pb = vl.interpolate(min(vl.length, vl.project(p) + 1))
                ux, uy = b.x - a.x, b.y - a.y
                vx, vy = pb.x - pa.x, pb.y - pa.y
                sin = abs(ux * vy - uy * vx) / max(1e-6, math.hypot(ux, uy) * math.hypot(vx, vy))
                half = width_of(t) / 2 / max(0.35, sin)
                crossings.append((s - half, s + half, t.get("highway"), t.get("name") or t.get("ref") or ""))
        if not crossings:
            continue
        crossings.sort()
        major = [c for c in crossings if c[2] in MAJOR] or crossings
        # the main span: over the biggest road, from its first to its last carriageway
        m0 = min(c[0] for c in major) - 1.5
        m1 = max(c[1] for c in major) + 1.5
        sc = (m0 + m1) / 2
        cpt = line.interpolate(sc)
        a = line.interpolate(max(0, sc - 3)); b = line.interpolate(min(line.length, sc + 3))
        heading = math.atan2(b.y - a.y, b.x - a.x)
        ch, sh = math.cos(-heading), math.sin(-heading)
        rel = [[round((x - cpt.x) * ch - (y - cpt.y) * sh, 2), round((x - cpt.x) * sh + (y - cpt.y) * ch, 2)] for x, y in line.coords]
        # stairs at the two ends: along an OSM steps way that meets the end, else down along the road beside it
        stairs = []
        ids = path_nodes(comp, bridges)
        for end, node in (("start", ids[0]), ("end", ids[-1])):
            got = None
            for c, at_end in steps_at.get(node, []):
                far = c[0] if at_end else c[-1]
                near = c[-1] if at_end else c[0]
                ang = math.atan2(far[1] - near[1], far[0] - near[0]) - heading
                got = round(math.atan2(math.sin(ang), math.cos(ang)), 3)
                break
            stairs.append({"at": end, "dir": got})
        wids = sorted(bridges[k][0] for k in comp)
        style = "arch" if ARCH & set(wids) else "girder"
        names = sorted({c[3] for c in major if c[3]})
        osm_name = next((bridges[k][1].get("name") for k in comp if bridges[k][1].get("name")), None)
        sites.append({
            "id": f"fb-{wids[0]}", "name": osm_name or (f"Footbridge over {names[0]}" if names else "Footbridge"),
            "osm": wids, "style": style, "x": round(cpt.x, 2), "y": round(cpt.y, 2), "heading": round(heading, 4),
            "path": rel, "main": [round(m0 - sc, 2), round(m1 - sc, 2)],
            "roads": [[round(c[0] - sc, 2), round(c[1] - sc, 2)] for c in crossings],
            "stairs": stairs,
        })
    sites.sort(key=lambda s: s["id"])
    out = ROOT / "src/roads/footbridges.gen.ts"
    body = ",\n".join("  " + json.dumps(s, separators=(", ", ": ")) for s in sites)
    out.write_text("// Generated by tools/roads/footbridges.py from OSM: footbridge sites (do not edit; edits go through the toolbox).\n"
                   "import type { FootbridgeSite } from './types';\n\n"
                   f"export const FOOTBRIDGE_SITES: FootbridgeSite[] = [\n{body},\n];\n")
    print(f"{len(sites)} footbridge sites ({sum(s['style'] == 'arch' for s in sites)} arch) -> {out.relative_to(ROOT)}")


def sidepath(line: LineString, vbridges: list, tree) -> bool:
    """Most of the line lies within 14 m of a road bridge and runs along it."""
    near = [vbridges[j] for j in tree.query(line.buffer(14), predicate="intersects")]
    if not near:
        return False
    hits = 0
    n = 10
    for k in range(n):
        s = line.length * (k + 0.5) / n
        p = line.interpolate(s)
        a, b = line.interpolate(max(0, s - 2)), line.interpolate(min(line.length, s + 2))
        ux, uy = b.x - a.x, b.y - a.y
        for vb in near:
            if vb.distance(p) > 14:
                continue
            q = vb.project(p)
            c, d = vb.interpolate(max(0, q - 2)), vb.interpolate(min(vb.length, q + 2))
            vx, vy = d.x - c.x, d.y - c.y
            cos = abs(ux * vx + uy * vy) / max(1e-6, math.hypot(ux, uy) * math.hypot(vx, vy))
            if cos > 0.94:
                hits += 1
                break
    return hits >= n * 0.5


def chain(comp: list, bridges: list):
    ids = path_nodes(comp, bridges)
    if ids is None:
        return None
    coords = {}
    for k in comp:
        for p, n in zip(bridges[k][2], bridges[k][3]):
            coords[int(n)] = (float(p[0]), float(p[1]))
    return [coords[n] for n in ids]


def path_nodes(comp: list, bridges: list):
    """Node ids along the longest chain through the component's ways."""
    adj = defaultdict(list)
    for k in comp:
        n = [int(x) for x in bridges[k][3]]
        for a, b in zip(n, n[1:]):
            adj[a].append(b); adj[b].append(a)
    ends = [n for n, v in adj.items() if len(v) == 1] or list(adj)[:1]
    best = None
    for s in ends:
        prev, order = {s: None}, [s]
        for n in order:
            for m in adj[n]:
                if m not in prev:
                    prev[m] = n; order.append(m)
        far = order[-1]
        path = []
        while far is not None:
            path.append(far); far = prev[far]
        if best is None or len(path) > len(best):
            best = path[::-1]
    return best


if __name__ == "__main__":
    main()
