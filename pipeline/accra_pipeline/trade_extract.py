"""What the market stands' placement (trade.py) needs of the big stage files, taken out once (19 Dec 2026).

The stages' pickles unpack to gigabytes (1.4 million buildings, 1.2 million walls); the placement is run over and over
while it is tuned. So each is read here by itself, in a process of its own, one after another, and only what stands within
REACH of a road is kept, as arrays of geometry:

  cd pipeline && uv run python -m accra_pipeline.trade_extract            all of them, those older than their source
  cd pipeline && uv run python -m accra_pipeline.trade_extract roads      one by itself

  cache/trade/place/roads.pkl      surfaces, sidewalks, kerbs, drains, crossings, medians, decks, rails, the ways' lines
                                   (class, width), the street furniture
  cache/trade/place/buildings.pkl  footprints near a road (cleared of carriageways as the pack stage does), type, context
  cache/trade/place/walls.pkl      walls and gates near a road
  cache/trade/place/osm.pkl        mapped places: stops, stations, markets, schools, fuel, worship, malls, mobile money

Nothing here writes to the stages or to public/.
"""
import gc
import pickle
import subprocess
import sys
import time

import numpy as np
import shapely

from .fetch import CACHE

STAGE = CACHE / "stage"
OUT = CACHE / "trade" / "place"
REACH = 14.0            # from a road's surface (m): a container shop stands up to 8 m back and is 6 m long
PARTS = {"roads": ["roads.pkl"], "osm": ["osm.pkl"], "buildings": ["buildings_t.pkl", "clear.pkl"], "walls": ["walls.pkl"]}


def load(p):
    with open(p, "rb") as f:
        return pickle.load(f)


def save(name, d):
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT / f"{name}.tmp"
    with open(tmp, "wb") as f:
        pickle.dump(d, f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.replace(OUT / f"{name}.pkl")
    print(f"  {name}: " + ", ".join(f"{k} {len(v):,}" for k, v in d.items() if hasattr(v, "__len__")), flush=True)


def geoms(rows):
    a = np.empty(len(rows), object)
    a[:] = rows
    return a


def roads():
    c = load(STAGE / "roads.pkl")["chunks"].values()
    out = {}
    for k in ("surfaces", "sidewalks", "shoulders", "kerbs", "medians"):
        rows = [r for ch in c for r in ch.get(k, [])]
        out[k] = geoms([r[0] for r in rows])
        out[k + "_k"] = np.array([int(r[1]) for r in rows], np.int16)
    for k in ("drains", "crossings", "decks", "rails"):
        rows = [r for ch in c for r in ch.get(k, [])]
        out[k] = geoms([r[0] if isinstance(r, tuple) else r for r in rows])
        out[k + "_k"] = [tuple(float(v) for v in r[1:] if isinstance(v, (int, float, np.number))) if isinstance(r, tuple) else () for r in rows]
    ax = [r for ch in c for r in ch.get("axes", [])]
    out["axes"] = geoms([r[0] for r in ax])
    out["axes_k"] = [tuple(r[1:]) for r in ax]
    f = [r for ch in c for r in ch.get("furniture", []) if isinstance(r[0], (int, np.integer))]
    out["furniture"] = np.array([[float(v) for v in r[:5]] for r in f], np.float64)
    save("roads", out)


def near(polys, reach=REACH):
    """which geometries stand within `reach` of a road's surface"""
    surf = load(OUT / "roads.pkl")["surfaces"]
    shapely.prepare(surf)
    tree = shapely.STRtree(polys)
    keep = np.zeros(len(polys), bool)
    keep[np.unique(tree.query(surf, predicate="dwithin", distance=reach)[1])] = True
    return keep


def buildings():
    from . import clearance
    B = load(STAGE / "buildings_t.pkl")["buildings"]
    print("  a building:", {k: (v if not hasattr(v, "geom_type") else v.geom_type) for k, v in B[0].items()}, flush=True)
    B = clearance.apply(B)
    poly = geoms([b["poly"] for b in B])
    keys = [k for k in ("key", "type", "typ", "ctx", "height", "flags", "fl") if k in B[0]]
    cols = {k: np.array([b[k] for b in B]) for k in keys}
    del B
    k = near(poly)
    save("buildings", {"poly": poly[k], **{n: v[k] for n, v in cols.items()}})


def walls():
    W = load(STAGE / "walls.pkl")
    line = geoms([shapely.LineString(w["xy"]) if len(w["xy"]) > 1 else shapely.Point(w["xy"][0]) for w in W["walls"]])
    g = W["gates"]
    gates = np.array([[q["x"], q["y"], q["head"], q["w"], q["ctx"]] for q in g], np.float64)
    del W, g
    k = near(line)
    kg = near(shapely.points(gates[:, :2]))
    save("walls", {"line": line[k], "gates": gates[kg]})


WANT = {"amenity": {"marketplace", "bus_station", "taxi", "school", "kindergarten", "college", "university", "fuel", "place_of_worship", "mobile_money_agent",
                    "money_transfer", "fast_food", "restaurant", "bar", "pub", "hospital", "clinic", "bank", "ferry_terminal"},
        "highway": {"bus_stop", "crossing", "footway"}, "shop": None, "public_transport": {"station", "platform", "stop_position"}, "natural": {"beach", "sand"},
        "landuse": {"retail", "commercial", "industrial", "fishing_harbour"}, "leisure": {"stadium", "park", "beach_resort"}, "place": {"square"},
        "tourism": {"hotel"}, "man_made": {"pier"}}


def wanted(t):
    return any(k in t and (v is None or t[k] in v) for k, v in WANT.items())


def osm():
    o = load(STAGE / "osm.pkl")
    pts = [(t, x, y) for _, t, x, y in o["points"] if wanted(t)]
    ar = [(t, g) for _, t, g in o["areas"] if wanted(t) and not g.is_empty]
    save("osm", {"pt_tags": [p[0] for p in pts], "pt": np.array([p[1:] for p in pts], np.float64), "ar_tags": [a[0] for a in ar], "ar": geoms([a[1] for a in ar])})


def main(args):
    if len(args) == 1 and args[0] in PARTS:
        # (the collector walks every object made while a pickle of millions unpacks, again and again)
        gc.disable()
        t = time.time()
        globals()[args[0]]()
        print(f"{args[0]}: {time.time() - t:.0f} s", flush=True)
        return
    for name, src in PARTS.items():
        made = OUT / f"{name}.pkl"
        newest = max((STAGE / s).stat().st_mtime for s in src if (STAGE / s).exists())
        if made.exists() and made.stat().st_mtime > newest and "--again" not in args:
            print(f"{name}: as it was")
            continue
        subprocess.run([sys.executable, "-m", "accra_pipeline.trade_extract", name], check=True)


if __name__ == "__main__":
    main(sys.argv[1:])
