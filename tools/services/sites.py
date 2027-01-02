"""Where a workshop's yard has room (1 Jan 2027, docs/game/vehicle-life.md "Places"): beside a road, in or near a district
of garages, on ground where nothing stands. Reads the market stands' own extract of the roads, buildings, walls, drains,
water, parked cars, fuel stations and what was placed by hand (pipeline/cache/trade/place, accra_pipeline/trade.py
`solid`), so what it calls free is free of all of them; and the stands themselves (public/data/v1/stands.bin).

  cd pipeline && PYTHONPATH=. uv run python ../tools/services/garages.py <dir>/garages.json     (once)
  cd pipeline && PYTHONPATH=. uv run python ../tools/services/sites.py --out <dir>     prints the best of each district, writes <dir>/sites.json
       --map                     and a plan of each
       --districts <file>        others than districts.json
It writes nothing in the tree: the picks are copied by hand into tools/services/workshops.json, which places.mjs reads.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline import trade as T  # noqa: E402
sys.path.insert(0, str(Path(__file__).parent))
import marks  # noqa: E402

# the yard (m): along the road, and back from it. wasm/accra-yard lays its models in the same box
W, D = 13.0, 9.4
GAP = 1.3             # from the road's edge, its footway and its drain to the yard's front
DISTRICTS = json.loads(Path(sys.argv[sys.argv.index("--districts") + 1] if "--districts" in sys.argv else Path(__file__).parent / "districts.json").read_text())


def slots(ways, x, y, r):
    """every 2 m of the streets' sides within r of a point, as trade.py slots(): what the two sides are made of"""
    rows = []
    for k, w in enumerate(ways):
        p = w["p"]
        if w["cls"] in (1, 6, 12, 13, 14) or np.hypot(*(p - (x, y)).T).min() > r + 200:
            continue
        seg = np.hypot(*np.diff(p, axis=0).T)
        p = p[np.r_[True, seg > 1e-6]]
        seg = np.hypot(*np.diff(p, axis=0).T)
        if seg.sum() < 20:
            continue
        cum = np.r_[0, np.cumsum(seg)]
        for s in np.arange(8.0, cum[-1] - 8.0, 2.0):
            i = min(np.searchsorted(cum, s, side="right") - 1, len(seg) - 1)
            t = (p[i + 1] - p[i]) / seg[i]
            at = p[i] + t * (s - cum[i])
            if math.hypot(*(at - (x, y))) > r:
                continue
            for side in (1, -1):
                pr = w["prof"][0:5] if side == 1 else w["prof"][5:10]
                n = np.array([-t[1], t[0]]) * side
                rows.append((k, at, t, n, w["hw"] + (0.18 if pr[0] else 0), pr[0] > 0, pr[1] * 0.1, pr[2], pr[3] * 0.1, w["cls"]))
    return rows


def main(args):
    out = Path(args[args.index("--out") + 1]); out.mkdir(parents=True, exist_ok=True)
    garages = json.loads((out / "garages.json").read_text())
    gxy = np.array([(g[2], g[3]) for g in garages])
    roads, osm, blds, walls = T.load("roads"), T.load("osm"), T.load("buildings"), T.load("walls")
    ways = T.streets()
    cand, of = [], []
    for d, q in enumerate(DISTRICTS):
        for r in slots(ways, q["x"], q["y"], q["r"]):
            if r[7] in (1, 3):       # (an open drain between the road and the yard: no car gets in)
                continue
            off = r[4] + r[6] + (r[8] if r[7] == 2 else 0) + GAP + D / 2
            cand.append((r[1] + r[3] * off, r[2], r[3], off, r))
            of.append(d)
    of = np.array(of)
    at = np.array([c[0] for c in cand])
    print(f"{len(cand)} slots", flush=True)
    shapes, what = T.solid(roads, walls, blds, osm, ways, T.Near(at))
    # the market stands and everything else that is laid beside a road by a rule
    import gzip, struct
    b = (T.DATA / "stands.bin").read_bytes()
    b = gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b
    n, cells = struct.unpack("<II", b[4:12])
    c = np.frombuffer(b, np.dtype([("x", "<i2"), ("y", "<i2"), ("f", "<u4")]), cells, 12)
    xy = np.frombuffer(b, "<u2", 2 * n, 12 + 8 * cells).reshape(2, n).astype(float) / 128
    ci = np.repeat(np.arange(cells), np.diff(np.r_[c["f"], n]))
    st = np.stack([xy[0] + c["x"][ci] * 500.0, xy[1] + c["y"][ci] * 500.0], 1)
    shapes = np.r_[shapes, shapely.buffer(shapely.points(st), 2.0, quad_segs=2)]
    what = np.r_[what, np.full(n, "stand", object)]
    tree = shapely.STRtree(shapes)
    t, nn = np.array([c[1] for c in cand]), np.array([c[2] for c in cand])
    yard = T.rects(at, t, nn, W + 1.0, D + 1.0)
    bad = np.zeros(len(at), bool)
    bad[np.unique(tree.query(yard, predicate="intersects")[0])] = True
    # its way in: the bay's width and more, from the road's edge to the yard's front, nothing solid in it
    off, edge = np.array([c[3] for c in cand]), np.array([c[4][4] for c in cand])
    lane = T.rects(at - nn * ((off - edge) / 2 + D / 4)[:, None], t, nn, W - 1, np.maximum(off - edge - D / 2, 0.4))
    hard = shapely.STRtree(shapes[np.isin(what, ("wall", "building", "post", "drain", "tank", "stand", "deck", "parked", "placed", "gate", "driveway"))])
    bad[np.unique(hard.query(lane, predicate="intersects")[0])] = True
    steep = T.slope(at)
    bad |= steep > 0.035
    # (the hand-built places' own grounds: one yard stood on a cathedral's forecourt, 1 Jan 2027)
    for _, x0, y0, x1, y1 in marks.boxes():
        bad |= (at[:, 0] > x0 - 12) & (at[:, 0] < x1 + 12) & (at[:, 1] > y0 - 12) & (at[:, 1] < y1 + 12)
    print(f"{(~bad).sum()} free", flush=True)
    res = []
    for d, q in enumerate(DISTRICTS):
        i = np.flatnonzero((of == d) & ~bad)
        if not len(i):
            print(q["name"], "nothing")
            continue
        dist = np.hypot(at[i, 0] - q["x"], at[i, 1] - q["y"])
        kerb = np.array([cand[k][4][5] for k in i])
        cls = np.array([cand[k][4][9] for k in i])
        # (beside a garage that is mapped there, if there is one within a quarter of a kilometre)
        real = np.hypot(at[i, 0][:, None] - gxy[:, 0], at[i, 1][:, None] - gxy[:, 1])
        who, close = real.argmin(1), np.minimum(real.min(1), 400)
        score = dist / 250 + close / 60 + kerb * 1.5 + steep[i] * 60 + np.where(cls <= 4, 0, np.where(cls <= 10, 0.5, 1.5))
        kept = []
        for k in np.argsort(score):
            if all(math.hypot(*(at[i[k]] - at[i[j]])) > 110 for j in kept):
                kept.append(k)
            if len(kept) >= 5:
                break
        for k in kept:
            j = i[k]
            head = math.degrees(math.atan2(-nn[j, 0], -nn[j, 1])) % 360
            res.append({"d": q["name"], "x": round(float(at[j, 0]), 1), "y": round(float(at[j, 1]), 1), "h": round(head, 1), "far": round(float(dist[k])), "slope": round(float(steep[j]), 3),
                        "cls": int(cls[k]), "kerb": bool(kerb[k]), "way": ways[cand[j][4][0]]["id"], "off": round(float(off[j]), 1),
                        "garage": [round(float(close[k])), *garages[who[k]][:2]]})
            print(res[-1], flush=True)
    (out / "sites.json").write_text(json.dumps(res, indent=0))
    if "--map" in args:
        for k, s in enumerate(res):
            T.plan_picture(out / f"site_{k:02d}_{s['d'].replace(' ', '').replace('/', '')}.png", s["x"], s["y"], 45, [], shapes, what_col(what), tree, [(s["x"], s["y"], s["d"])], None, None)


def what_col(w):
    w = w.copy()
    w[w == "stand"] = "placed"
    return w


if __name__ == "__main__":
    main(sys.argv[1:])
