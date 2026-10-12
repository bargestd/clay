"""What is wrong with a set of compound walls: how much of it stands where a wall cannot.
   cd pipeline && PYTHONPATH=. uv run python ../tools/walls/wallcheck.py [--walls=walls.pkl] [--worst=20] [--json]
Reads the stage files (walls, roads, buildings, overview) and prints, for the generated and the mapped walls:
  lines, length, vertices, wall pieces and gates (the pieces are what the game pays for: 6 triangles each);
  wall on a road surface, sidewalk or shoulder; in a roadside drain channel; on any barrier of plots.py (those, and
  bridges, cuttings, water, storm drains, railway, airport pavement);
  wall inside a building (more than 0.35 m in from its outline);
  walls that cross another (away from both walls' ends); and wall that runs within 1.5 m of another wall for more than
  4 m (a double wall).
`--worst=N` lists the N lines with the most length on a road, with where they are, for tools/walls/wallmap.py."""
import json
import pickle
import sys

import numpy as np
import shapely
from shapely.geometry import LineString

from accra_pipeline.fetch import CACHE
from accra_pipeline.plots import barriers

STAGE = CACHE / "stage"
opts = dict(a[2:].split("=", 1) if "=" in a else (a[2:], "1") for a in sys.argv[1:] if a.startswith("--"))
with open(STAGE / opts.get("walls", "walls.pkl"), "rb") as f:
    W = pickle.load(f)
with open(STAGE / "roads.pkl", "rb") as f:
    R = pickle.load(f)
with open(STAGE / "overview.pkl", "rb") as f:
    OV = pickle.load(f)
with open(STAGE / "buildings_t.pkl", "rb") as f:
    B = pickle.load(f)["buildings"]

lines = np.array([LineString(w["xy"]) for w in W["walls"]], dtype=object)
src = np.array([w["src"] for w in W["walls"]])
L = shapely.length(lines)
nv = np.array([len(w["xy"]) for w in W["walls"]])
# wall pieces as src/gen/walls.ts draws them: one per segment, and one more for every 8 m of it
npc = np.array([int(np.maximum(1, np.ceil(np.hypot(*np.diff(np.asarray(w["xy"], np.float64), axis=0).T) / 8.0)).sum()) for w in W["walls"]])


def inside(polys: np.ndarray) -> np.ndarray:
    """Length of each wall line inside any of the polygons."""
    a, b = shapely.STRtree(polys).query(lines, predicate="intersects")
    out = np.zeros(len(lines))
    np.add.at(out, a, shapely.length(shapely.intersection(lines[a], polys[b])))
    return out


street, bars = barriers(R, OV)
drains, dw = [], []
for tl in R["chunks"].values():
    for line, _typ, w in tl.get("drains", ()):
        drains.append(line)
        dw.append(w)
on_street = inside(street)
in_drain = inside(shapely.buffer(np.array(drains, dtype=object), np.array(dw) / 2.0, cap_style="flat", quad_segs=2))
on_bar = inside(bars)
bp = shapely.buffer(np.array([b["poly"] for b in B], dtype=object), -0.35)
in_bld = inside(bp[~shapely.is_empty(bp)])
tree = shapely.STRtree(lines)
a, b = tree.query(lines, predicate="crosses")
m = a < b
a, b = a[m], b[m]
at = shapely.intersection(lines[a], lines[b])
ends = lambda g: shapely.union(shapely.get_point(g, 0), shapely.get_point(g, -1))
m = (shapely.distance(at, ends(lines[a])) > 0.6) & (shapely.distance(at, ends(lines[b])) > 0.6)     # not a wall's end carried into the wall it meets
crossing = np.zeros(len(lines), bool)
crossing[a[m]] = True
crossing[b[m]] = True
a, b = tree.query(lines, predicate="dwithin", distance=1.5)
m = a != b
a, b = a[m], b[m]
run = shapely.length(shapely.intersection(lines[a], shapely.buffer(lines[b], 1.5, cap_style="flat")))
double = np.zeros(len(lines))
np.maximum.at(double, a, np.where(run > 4.0, run, 0.0))

out = {}
for name, s in (("generated", 0), ("mapped", 1)):
    k = src == s
    out[name] = {
        "lines": int(k.sum()), "km": round(float(L[k].sum()) / 1000, 1), "vertices": int(nv[k].sum()), "pieces": int(npc[k].sum()),
        "gates": sum(1 for g in W["gates"] if g["src"] == s),
        "on_road_km": round(float(on_street[k].sum()) / 1000, 2), "on_road_lines": int((on_street[k] > 0.5).sum()),
        "in_drain_km": round(float(in_drain[k].sum()) / 1000, 2), "in_drain_lines": int((in_drain[k] > 1.0).sum()),
        "on_barrier_km": round(float(on_bar[k].sum()) / 1000, 2), "on_barrier_lines": int((on_bar[k] > 0.5).sum()),
        "in_building_km": round(float(in_bld[k].sum()) / 1000, 2), "in_building_lines": int((in_bld[k] > 0.5).sum()),
        "crossing_lines": int(crossing[k].sum()),
        "double_km": round(float(double[k].sum()) / 1000, 1), "double_lines": int((double[k] > 0).sum()),
    }
if "json" in opts:
    print(json.dumps(out))
else:
    print(f"{opts.get('walls', 'walls.pkl')}")
    for name, o in out.items():
        print(f"  {name}: {o['lines']:,} lines, {o['km']:,} km, {o['vertices']:,} vertices, {o['pieces']:,} wall pieces, {o['gates']:,} gates")
        print(f"    on a road surface, sidewalk or shoulder: {o['on_road_km']} km in {o['on_road_lines']:,} lines")
        print(f"    in a roadside drain: {o['in_drain_km']} km in {o['in_drain_lines']:,} lines")
        print(f"    on any barrier: {o['on_barrier_km']} km in {o['on_barrier_lines']:,} lines")
        print(f"    inside a building: {o['in_building_km']} km in {o['in_building_lines']:,} lines")
        print(f"    crossing another wall: {o['crossing_lines']:,} lines")
        print(f"    within 1.5 m of another wall for over 4 m: {o['double_km']} km in {o['double_lines']:,} lines")
for i in np.argsort(-on_street)[:int(opts.get("worst", 0))]:
    c = lines[i].centroid
    print(f"  wall {i}: {on_street[i]:.1f} of {L[i]:.1f} m on a road, {'mapped' if src[i] else 'generated'}, at {c.x:.0f},{c.y:.0f}")
