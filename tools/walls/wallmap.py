"""Plan drawings of the compound walls against the roads and buildings they stand among, for checking plots.py.
   cd pipeline && PYTHONPATH=. uv run python ../tools/walls/wallmap.py OUT_DIR x,y[,radius[,name]] [x,y,...] [--walls=FILE]
Grey: road surface; light grey: sidewalk and shoulder; blue: water; buildings in buff (walled ones darker); walls in black,
the parts inside a road in red; gates as green bars. One PNG per point (default radius 90 m), 1 px = radius / 600 m.
`--walls=` reads another stage file (walls_debug.pkl from a PLOTS_BBOX run) in place of walls.pkl."""
import pickle
import sys

import numpy as np
import shapely
from PIL import Image, ImageDraw
from shapely.geometry import LineString, box

from accra_pipeline.fetch import CACHE

STAGE = CACHE / "stage"
args = [a for a in sys.argv[1:] if not a.startswith("--")]
opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--"))
out = args[0]
pts = []
for a in args[1:]:
    v = a.split(",")
    pts.append((float(v[0]), float(v[1]), float(v[2]) if len(v) > 2 else 90.0, v[3] if len(v) > 3 else f"{v[0]}_{v[1]}"))

with open(STAGE / opts.get("walls", "walls.pkl"), "rb") as f:
    W = pickle.load(f)
with open(STAGE / "roads.pkl", "rb") as f:
    R = pickle.load(f)
with open(STAGE / "buildings_t.pkl", "rb") as f:
    B = pickle.load(f)["buildings"]
with open(STAGE / "overview.pkl", "rb") as f:
    OV = pickle.load(f)
street = {k: [] for k in ("surfaces", "sidewalks", "shoulders")}
for tl in R["chunks"].values():
    for k in street:
        street[k] += [g for g, _ in tl[k] if g is not None and not g.is_empty]
street = {k: np.array(v, dtype=object) for k, v in street.items()}
trees = {k: shapely.STRtree(v) for k, v in street.items()}
bp = np.array([b["poly"] for b in B], dtype=object)
btree = shapely.STRtree(bp)
wl = np.array([LineString(w["xy"]) for w in W["walls"]], dtype=object)
wtree = shapely.STRtree(wl)
owners = {w["owner"] for w in W["walls"]}
water = np.array([g for g in OV.get("water_polys", [])], dtype=object) if "water_polys" in OV else None

S = 1200
for x, y, r, name in pts:
    sc = S / (2 * r)
    P = lambda p: ((p[0] - x + r) * sc, (r - (p[1] - y)) * sc)
    im = Image.new("RGB", (S, S), (236, 232, 222))
    d = ImageDraw.Draw(im)
    view = box(x - r, y - r, x + r, y + r)

    def fill(g, col):
        for p in getattr(g, "geoms", [g]):
            if p.geom_type != "Polygon" or p.is_empty:
                continue
            d.polygon([P(c) for c in p.exterior.coords], fill=col)
            for h in p.interiors:
                d.polygon([P(c) for c in h.coords], fill=(236, 232, 222))
    for k, col in (("shoulders", (214, 206, 190)), ("sidewalks", (200, 200, 196)), ("surfaces", (150, 150, 152))):
        for i in trees[k].query(view, predicate="intersects"):
            fill(street[k][i].intersection(view), col)
    near_streets = shapely.unary_union([street[k][i] for k in street for i in trees[k].query(view, predicate="intersects")])
    for i in btree.query(view, predicate="intersects"):
        fill(bp[i], (196, 150, 96) if i in owners else (226, 196, 150))
        d.line([P(c) for c in bp[i].exterior.coords], fill=(120, 90, 60), width=1)
    for i in wtree.query(view, predicate="intersects"):
        ln = wl[i]
        d.line([P(c) for c in ln.coords], fill=(0, 0, 0) if W["walls"][i]["src"] == 0 else (90, 0, 140), width=2)
        bad = ln.intersection(near_streets)
        for pc in getattr(bad, "geoms", [bad]):
            if pc.geom_type == "LineString" and pc.length > 0.05:
                d.line([P(c) for c in pc.coords], fill=(230, 0, 0), width=4)
    for g in W["gates"]:
        if abs(g["x"] - x) < r and abs(g["y"] - y) < r:
            tx, ty = np.cos(g["head"]) * g["w"] / 2, np.sin(g["head"]) * g["w"] / 2
            d.line([P((g["x"] - tx, g["y"] - ty)), P((g["x"] + tx, g["y"] + ty))], fill=(0, 150, 60), width=4)
    step = 10 if r <= 120 else 50
    for k in range(int(-r // step) * step, int(r) + 1, step):
        d.line([P((x + k, y - r)), P((x + k, y - r + 3 / sc * 2))], fill=(0, 0, 0))
    d.text((6, 6), f"{name}  centre ({x:.0f}, {y:.0f})  radius {r:.0f} m  ticks {step} m", fill=(0, 0, 0))
    im.save(f"{out}/{name}.png")
    print(f"{out}/{name}.png")
