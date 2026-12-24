"""Footbridge sites from OSM -> src/roads/footbridges.gen.ts (placements for the procedural footbridges, src/roads/footbridge.ts).

  cd pipeline && uv run python ../tools/roads/footbridges.py

A site is a chain of connected footway bridges (the main span plus its approach decks) at least 25 m long that crosses a
road. For each: the walkway path relative to the main span's centre, the carriageways under it (intervals along the path,
for the piers), the stairs at the ends (from the OSM steps that meet them, else down along the road), the ways up that
are mapped (`ways`: its stairs and its ramps, each a line from the deck outwards), the satellite-traced shapes those
run through (`clear`: not drawn), and which of the city's designs it is
(docs/research/footbridges/README.md, section 2).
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
# which design each is, by its first way (docs/research/footbridges/README.md, section 2); the rest are "girder"
STYLE = {**dict.fromkeys((413842865, 752897219, 647531074), "arch"),            # A: Tetteh Quarshie, Mallam, Shiashie
         **dict.fromkeys((1549213110, 637359362), "truss"),                     # B: Abeka-Lapaz, Tetegu
         **dict.fromkeys((126879325, 632223480), "steel"),                      # E: Kaneshie
         **dict.fromkeys((611255400, 394441877, 590895817, 515089591), "slim"),  # F: Achimota to Ofankor
         **dict.fromkeys((765455980, 941519524, 1446280913), "box")}            # G: Tema interchange (the last two a guess)
# ways up whose tags say something else than what is there, or that go on in other ways: {way: [kind, *the ways after it]}
WAY_IS = {1394566556: "ramp", 1394566558: "ramp", 1392119962: "ramp", 1392119959: "ramp",
          659199101: "stairs", 659199100: "stairs", 90648821: "stairs", 1467159466: None, 413842871: None, 792512636: None}
GOES_ON = {647531071: [647531068, 647531070], 1395083982: [1394566552, 1395083981], 515091503: [515091505, 515091504],
           515091507: [515091506, 515091508]}
# both Kaneshie bridges have stairs to both sides at each end [Ojo 2022]; one is mapped
MIRROR = {126879325, 632223480}
# an end brought in (m: start, end) where the map has it inside the building beside it
TRIM = {632223480: (0.0, 2.8)}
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
    foot = {wid: (t, c, [int(x) for x in n]) for wid, t, c, n in roads if t.get("highway") in FOOT and len(c) > 1}
    foot_at = defaultdict(set)
    for wid, (t, c, n) in foot.items():
        for x in n:
            foot_at[x].add(wid)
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
        style = STYLE.get(wids[0], "girder")
        turn = lambda c: [[(x - cpt.x) * ch - (y - cpt.y) * sh, (x - cpt.x) * sh + (y - cpt.y) * ch] for x, y in c]  # noqa: E731
        ways = ways_up(wids, ids, rel, foot_at, foot, turn, wids[0] in MIRROR)
        t0, t1 = TRIM.get(wids[0], (0.0, 0.0))
        if t0 or t1:
            rel[0][0] = round(rel[0][0] + t0, 2); rel[-1][0] = round(rel[-1][0] - t1, 2)
            for w in ways:
                w["line"] = [[round(u - t1 if w["end"] else u + t0, 2), v] for u, v in w["line"]]
        names = sorted({c[3] for c in major if c[3]})
        osm_name = next((bridges[k][1].get("name") for k in comp if bridges[k][1].get("name")), None)
        sites.append({
            "id": f"fb-{wids[0]}", "name": osm_name or (f"Footbridge over {names[0]}" if names else "Footbridge"),
            "osm": wids, "style": style, "x": round(cpt.x, 2), "y": round(cpt.y, 2), "heading": round(heading, 4),
            "path": rel, "main": [round(m0 - sc, 2), round(m1 - sc, 2)],
            "roads": [[round(c[0] - sc, 2), round(c[1] - sc, 2)] for c in crossings],
            "stairs": stairs, "ways": ways,
        })
    sites.sort(key=lambda s: s["id"])
    in_the_way(sites)
    out = ROOT / "src/roads/footbridges.gen.ts"
    body = ",\n".join("  " + json.dumps(s, separators=(", ", ": ")) for s in sites)
    out.write_text("// Generated by tools/roads/footbridges.py from OSM: footbridge sites (do not edit; edits go through the toolbox).\n"
                   "import type { FootbridgeSite } from './types';\n\n"
                   f"export const FOOTBRIDGE_SITES: FootbridgeSite[] = [\n{body},\n];\n")
    print(f"{len(sites)} footbridge sites ({sum(len(s['ways']) for s in sites)} ways up) -> {out.relative_to(ROOT)}")


def length(c) -> float:
    return sum(math.dist(a, b) for a, b in zip(c, c[1:]))


def ways_up(wids: list, ids: list, rel: list, foot_at: dict, foot: dict, turn, mirror: bool) -> list:
    """The stairs and ramps that leave the deck, each [its end, its kind, its line from the deck outwards]: the path's own
    lengths off the main line (those are its ramps), and the mapped ways that meet it. A footway too short to be a ramp
    (under 40 m) is left out: where the stairs come down on the pavement."""
    # the straight run over the road: the same points as wasm/accra-structs footbridge.rs straight()
    on = [abs(v) < 2.6 for _, v in rel]
    n = len(rel)
    mid = next((k - 1 for k in range(n - 1, 0, -1) if on[k] and on[k - 1] and (rel[k - 1][0] <= 0) != (rel[k][0] <= 0)), 0)
    a, b = mid, min(mid + 1, n - 1)
    while a > 0 and on[a - 1] and abs(rel[a - 1][0] - rel[a][0]) > 0.5:
        a -= 1
    while b + 1 < n and on[b + 1] and abs(rel[b + 1][0] - rel[b][0]) > 0.5:
        b += 1
    out = []

    def put(end: int, kind: str, line: list) -> None:
        pts = [[round(float(u), 2), round(float(v), 2)] for u, v in line]
        out.append({"end": end, "kind": kind, "line": pts})
        if mirror and kind == "stairs":
            out.append({"end": end, "kind": kind, "line": [[u, round(-v, 2) + 0.0] for u, v in pts]})

    for end, tail in ((0, rel[:a + 1][::-1]), (1, rel[b:])):
        if length(tail) > 40:
            put(end, "ramp", tail)
    for k in range(a, b + 1):
        for w in sorted(foot_at[ids[k]] - set(wids)):
            t, c, nodes = foot[w]
            if w in WAY_IS and WAY_IS[w] is None:
                continue
            line, j = turn(c), nodes.index(ids[k])
            # both ways from where it meets the deck
            for part in (line[:j + 1][::-1], line[j:]):
                if len(part) < 2 or length(part) < 4:
                    continue
                far = part[-1]
                for nxt in GOES_ON.get(w, []):
                    more = turn(foot[nxt][1])
                    if math.dist(more[-1], far) < math.dist(more[0], far):
                        more = more[::-1]
                    part = part + more[1:]
                    far = part[-1]
                l = length(part)
                kind = "stairs" if t.get("highway") == "steps" else "ramp"
                if w in WAY_IS:
                    kind = WAY_IS[w] if l > 40 or WAY_IS[w] == "stairs" else "stairs"
                if kind == "ramp" and (l < 40 or l > 190):
                    continue
                put(0 if rel[k][0] < (rel[a][0] + rel[b][0]) / 2 else 1, kind, part)
    return out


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


def in_the_way(sites: list) -> None:
    """Each site's `clear`: the middles of the satellite-traced shapes (Open Buildings) its ways up run through, most of
    them the stairs or the ramp itself seen from above. As the packs have them (clear.pkl applied). Not drawn:
    src/gen/footbridgeClear.ts."""
    import numpy as np
    from accra_pipeline.clearance import uid

    stage = ROOT / "pipeline" / "cache" / "stage"
    with open(stage / "buildings.pkl", "rb") as f:
        bs = [b for b in pickle.load(f)["buildings"] if b["src"] == 2]
    with open(stage / "clear.pkl", "rb") as f:
        cleared = pickle.load(f)["buildings"]
    cx, cy = np.array([b["cx"] for b in bs]), np.array([b["cy"] for b in bs])
    for s in sites:
        c, n = math.cos(s["heading"]), math.sin(s["heading"])
        lines = [LineString([(s["x"] + u * c - v * n, s["y"] + u * n + v * c) for u, v in w["line"]]).buffer(1.5, cap_style="flat") for w in s["ways"]]
        s["clear"] = []
        if not lines:
            continue
        ways = shapely.union_all(lines)
        for i in np.flatnonzero((abs(cx - s["x"]) < 180) & (abs(cy - s["y"]) < 180)):
            cut = cleared.get(uid(bs[i]))
            if cut is False:
                continue
            poly = bs[i]["poly"] if cut is None else cut
            if poly.intersection(ways).area > 1.0:
                s["clear"].append([round(poly.centroid.x, 2), round(poly.centroid.y, 2)])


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
