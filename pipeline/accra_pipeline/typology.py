"""Stage 5 (M5): building typology, street context, neighbour-aware colour assignment and final heights
-> cache/stage/buildings_t.pkl

Reads buildings_h.pkl (footprints, tags-derived attributes, heights), osm.pkl (raw tags), overview.pkl (roads, land-use
areas). Adds per building:
  typ     M5 type code (TYP below)
  ctx     district profile (CTX below), from built coverage, footprint size and land use
  front   index of the outer-ring edge that faces the nearest street (255 = none)
  rdd     distance to the nearest street, 0.5 m units (255 = 120 m or more)
  pal     wall colour index (low nibble) and roof colour index (high nibble), no two buildings within 3 m of each
          other share both (the neighbour-variety check, reported in the stats)
  fl      flag bits: 1 shopfront, 2 courtyard, 4 on a corner, 8 landmark
and refines guessed heights from the known heights around them (hsrc stays 3 = "type_guess"; the report splits the count).
Everything is deterministic: random draws come from hash32(key ^ salt).
"""
from __future__ import annotations

import pickle
import sys
import time
from collections import Counter

import numpy as np
import rasterio.features
import shapely
from rasterio.transform import from_origin
from scipy import ndimage
from scipy.spatial import cKDTree

from .common import BTYPE, hash32
from .fetch import CACHE
from .frame import DETAIL, QUANT
from .overview import AREA

STAGE = CACHE / "stage"

TYP = {
    "unknown": 0, "compound": 1, "bungalow": 2, "villa": 3, "block": 4, "mixed": 5, "unfinished": 6, "kiosk": 7, "hut": 8,
    "shed": 9, "warehouse": 10, "church": 11, "mosque": 12, "school": 13, "hospital": 14, "hotel": 15, "tower": 16,
    "midrise": 17, "retail": 18, "civic": 19, "market": 20, "fuel": 21, "carport": 22, "construction": 23, "stadium": 24,
    "transport": 25,
}
CTX = {"informal": 0, "commercial": 1, "planned": 2, "estate": 3, "industrial": 4, "sparse": 5}
FL_SHOP, FL_COURT, FL_CORNER, FL_LANDMARK = 1, 2, 4, 8
GENERIC_HOUSE, GENERIC_COMMERCIAL = 100, 101        # tagged only as "a house" / "a commercial building": resolved with context

CELL = 10.0
M32 = 0xFFFFFFFF


def hash_arr(x: np.ndarray, salt: int = 0) -> np.ndarray:
    """lowbias32 over an array (same function as common.hash32 / src/core/hash.ts), result in [0, 1)."""
    x = ((x.astype(np.uint64) ^ np.uint64(salt * 0x9E3779B1 & M32)) & np.uint64(M32))
    x ^= x >> np.uint64(16)
    x = (x * np.uint64(0x7FEB352D)) & np.uint64(M32)
    x ^= x >> np.uint64(15)
    x = (x * np.uint64(0x846CA68B)) & np.uint64(M32)
    x ^= x >> np.uint64(16)
    return x.astype(np.float64) / 4294967296.0


def tag_type(t: dict) -> int:
    """Type from OSM tags alone (0 = undecided, GENERIC_* = decided by footprint and context)."""
    b = (t.get("building") or t.get("building:part") or "yes").lower()
    am, rel, tour = t.get("amenity"), (t.get("religion") or "").lower(), t.get("tourism")
    if am == "place_of_worship" or b in ("church", "cathedral", "chapel", "mosque", "temple", "synagogue", "shrine"):
        return TYP["mosque"] if (rel == "muslim" or b == "mosque") else TYP["church"]
    if b in ("school", "university", "college", "kindergarten") or am in ("school", "university", "college", "kindergarten"):
        return TYP["school"]
    if b in ("hospital", "clinic") or am in ("hospital", "clinic", "doctors") or t.get("healthcare"):
        return TYP["hospital"]
    if b == "hotel" or tour in ("hotel", "guest_house", "hostel", "motel", "apartment", "chalet"):
        return TYP["hotel"]
    if am == "fuel":
        return TYP["fuel"]
    if am == "marketplace" or b in ("market", "marketplace"):
        return TYP["market"]
    if b in ("industrial", "warehouse", "factory", "manufacture", "hangar"):
        return TYP["warehouse"]
    if b in ("kiosk", "container"):
        return TYP["kiosk"]
    if b in ("roof", "carport", "canopy"):
        return TYP["carport"]
    if b == "construction" or t.get("construction"):
        return TYP["construction"]
    if b in ("stadium", "grandstand", "sports_hall", "sports_centre") or t.get("leisure") == "stadium":
        return TYP["stadium"]
    if b in ("train_station", "transportation", "station", "terminal"):
        return TYP["transport"]
    if b in ("civic", "public", "government", "fire_station", "police", "townhall", "courthouse") or am in ("police", "townhall", "courthouse"):
        return TYP["civic"]
    if b in ("hut", "cabin") and False:
        return TYP["hut"]
    if b in ("shed", "hut", "garage", "garages", "toilets", "kitchen", "service", "greenhouse", "barn", "stable"):
        return TYP["shed"]
    if b in ("apartments", "dormitory"):
        return TYP["block"]
    if b in ("office",) or t.get("office"):
        return TYP["midrise"]
    if b in ("retail", "supermarket", "commercial") or t.get("shop"):
        return GENERIC_COMMERCIAL
    if b in ("house", "detached", "semidetached_house", "bungalow", "residential", "terrace", "farm"):
        return GENERIC_HOUSE
    return 0


def quantised_outer(poly) -> np.ndarray:
    """The outer ring exactly as the packs store it (pack.py ring_q): 5 cm grid, no closing point, no repeats."""
    q = np.round(np.asarray(poly.exterior.coords)[:-1] / QUANT)
    keep = np.ones(len(q), bool)
    keep[1:] = np.any(q[1:] != q[:-1], axis=1)
    q = q[keep]
    if len(q) > 1 and np.all(q[0] == q[-1]):
        q = q[:-1]
    return q * QUANT


def box_blur(a: np.ndarray, size: int) -> np.ndarray:
    return ndimage.uniform_filter(a, size=size, mode="constant")


def run() -> None:
    t0 = time.time()
    with open(STAGE / "buildings_h.pkl", "rb") as f:
        d = pickle.load(f)
    B = d["buildings"]
    n = len(B)
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    with open(STAGE / "overview.pkl", "rb") as f:
        ov = pickle.load(f)
    print(f"  loaded {n} buildings in {time.time() - t0:.0f} s", file=sys.stderr)

    # ------------------------------------------------------------------------------------------ per-building features
    key = np.array([b["key"] for b in B], np.uint32)
    src = np.array([b["src"] for b in B], np.uint8)
    hsrc = np.array([b["hsrc"] for b in B], np.uint8)
    height = np.array([b["height"] for b in B], np.float64)
    levels_est = np.array([b["levels_est"] for b in B], np.float64)
    polys = np.array([b["poly"] for b in B], dtype=object)
    cx = np.array([b["cx"] for b in B]); cy = np.array([b["cy"] for b in B])
    area = shapely.area(polys)
    mrr = shapely.minimum_rotated_rectangle(polys)
    rect = np.clip(area / np.maximum(shapely.area(mrr), 1e-6), 0.0, 1.0)
    mc = shapely.get_coordinates(mrr, return_index=True)
    idx = mc[1]
    mx, my = mc[0][:, 0], mc[0][:, 1]
    first = np.r_[0, np.flatnonzero(np.diff(idx)) + 1]
    e1 = np.hypot(mx[first + 1] - mx[first], my[first + 1] - my[first])
    e2 = np.hypot(mx[first + 2] - mx[first + 1], my[first + 2] - my[first + 1])
    aspect = np.maximum(e1, e2) / np.maximum(np.minimum(e1, e2), 1e-3)
    holes = np.array([len(p.interiors) for p in polys])

    # ------------------------------------------------------------------------------------------ tags
    tags_of: dict[tuple[int, int], dict] = {}
    for k, t, g in osm["buildings"]:
        tags_of[(0 if k[0] == "w" else 1, int(k[1:]))] = t
    for k, t, g in osm["parts"]:
        tags_of[(3, int(k[1:]))] = t
    typ = np.zeros(n, np.uint8)
    tagged = np.zeros(n, bool)
    for i, b in enumerate(B):
        if b["src"] == 2:
            continue
        t = tags_of.get((b["src"], b["key"]))
        if t:
            v = tag_type(t)
            if v:
                typ[i] = v
                tagged[i] = True

    # ------------------------------------------------------------------------------------------ context rasters (10 m)
    nx = int(round((DETAIL[2] - DETAIL[0]) / CELL)); ny = int(round((DETAIL[3] - DETAIL[1]) / CELL))
    gi = np.clip(((cx - DETAIL[0]) / CELL).astype(int), 0, nx - 1)
    gj = np.clip(((DETAIL[3] - cy) / CELL).astype(int), 0, ny - 1)     # north-first rows
    flat = gj * nx + gi
    a_sum = np.bincount(flat, weights=area, minlength=nx * ny).reshape(ny, nx)
    cnt = np.bincount(flat, minlength=nx * ny).reshape(ny, nx).astype(np.float64)
    known = hsrc <= 2
    hk_sum = np.bincount(flat[known], weights=height[known], minlength=nx * ny).reshape(ny, nx)
    hk_cnt = np.bincount(flat[known], minlength=nx * ny).reshape(ny, nx).astype(np.float64)
    W = 21                                                           # ~210 m window: coverage within ~100 m
    cov = box_blur(a_sum, W) / (CELL * CELL)
    cnt_w = box_blur(cnt, W) * W * W
    mean_a = box_blur(a_sum, W) * W * W / np.maximum(cnt_w, 1e-6)
    hk_cnt_w = box_blur(hk_cnt, 13) * 169
    hk_mean = box_blur(hk_sum, 13) * 169 / np.maximum(hk_cnt_w, 1e-6)
    cov_b, mean_a_b, hk_mean_b, hk_cnt_b = cov[gj, gi], mean_a[gj, gi], hk_mean[gj, gi], hk_cnt_w[gj, gi]

    # land use
    transform = from_origin(DETAIL[0], DETAIL[3], CELL, CELL)
    lu_rank = [AREA[k] for k in ("residential", "commercial", "industrial", "market", "education", "hospital", "stadium", "military",
                                  "parking", "construction")]
    shapes = []
    for rank in lu_rank:
        for a in ov["areas"]:
            if a["cat"] == rank and len(a["rings"][0]) >= 4:
                shapes.append((shapely.Polygon(a["rings"][0], [r for r in a["rings"][1:] if len(r) >= 4]), rank))
    lu_grid = rasterio.features.rasterize(shapes, out_shape=(ny, nx), transform=transform, fill=0, dtype="uint8")
    lu = lu_grid[gj, gi]

    # streets: nearest street class, distance and direction
    street_cls = set(range(0, 14))
    lines, rcls = [], []
    for r in ov["roads"]:
        if r["cls"] in street_cls and len(r["xy"]) >= 2 and not (r["flags"] & 4):
            lines.append(shapely.linestrings(r["xy"]))
            rcls.append(r["cls"])
    lines = np.array(lines, dtype=object)
    rcls = np.array(rcls, np.int16)
    tree = shapely.STRtree(lines)
    cents = shapely.points(cx, cy)
    near_i, near_d = tree.query_nearest(cents, return_distance=True, all_matches=False)
    order = np.argsort(near_i[0])
    ni_b = np.zeros(n, np.int64); nd_b = np.full(n, 1e9)
    ni_b[near_i[0]] = near_i[1]; nd_b[near_i[0]] = near_d
    rc = rcls[ni_b]
    sl = shapely.shortest_line(cents, lines[ni_b])
    sc = shapely.get_coordinates(sl, return_index=True)
    # start = centroid, end = nearest point on the street
    ends = np.zeros((n, 2)); ends[:, 0], ends[:, 1] = cx, cy
    last = np.r_[np.flatnonzero(np.diff(sc[1])), len(sc[1]) - 1]
    ends[sc[1][last]] = sc[0][last]
    dirx, diry = ends[:, 0] - cx, ends[:, 1] - cy
    dl = np.maximum(np.hypot(dirx, diry), 1e-6)
    dirx, diry = dirx / dl, diry / dl
    # distance from the footprint (not the centroid) to the street
    rd = shapely.distance(polys, lines[ni_b])
    print(f"  context rasters and street proximity at {time.time() - t0:.0f} s", file=sys.stderr)

    # ------------------------------------------------------------------------------------------ district profile
    ctx = np.full(n, CTX["planned"], np.uint8)
    ctx[(cov_b < 0.27) & (mean_a_b >= 150)] = CTX["estate"]                       # low-density estates, large plots
    ctx[cov_b < 0.10] = CTX["sparse"]
    ctx[(cov_b >= 0.55) | ((cov_b >= 0.36) & (mean_a_b < 90))] = CTX["informal"]   # Nima, Jamestown: coverage decides, OSM maps compounds
    ctx[(cov_b >= 0.33) & (mean_a_b >= 200)] = CTX["commercial"]                  # Makola-like blocks of big buildings
    ctx[(lu == AREA["commercial"]) | (lu == AREA["market"])] = CTX["commercial"]
    ctx[(cov_b >= 0.22) & (hk_mean_b >= 9.0) & (rc <= 4) & (rd < 40)] = CTX["commercial"]
    ctx[(lu == AREA["education"]) | (lu == AREA["hospital"]) | (lu == AREA["military"]) | (lu == AREA["stadium"])] = CTX["estate"]
    ctx[(cov_b < 0.2) & (mean_a_b > 350) & (lu == 0)] = CTX["industrial"]
    ctx[lu == AREA["industrial"]] = CTX["industrial"]

    # ------------------------------------------------------------------------------------------ the cascade
    u = hash_arr(key, 11)
    u2 = hash_arr(key, 12)
    road_adj = (rd < 14) & (rc <= 11)
    storeys = np.maximum(1.0, np.round(np.where(hsrc == 3, levels_est, (height - 0.8) / 3.0)))
    storeys = np.where(levels_est > 0, np.maximum(storeys, 1), storeys)
    todo = (typ == 0) | (typ == GENERIC_HOUSE) | (typ == GENERIC_COMMERCIAL)
    generic_commercial = typ == GENERIC_COMMERCIAL
    typ_c = typ.copy()

    def put(mask, code):
        nonlocal todo
        m = mask & todo
        typ_c[m] = code
        todo = todo & ~m

    # landmarks in land-use areas
    put((lu == AREA["education"]) & (area >= 140) & (height <= 30), TYP["school"])
    put((lu == AREA["hospital"]) & (area >= 140), TYP["hospital"])
    put((lu == AREA["stadium"]) & (area >= 300), TYP["stadium"])
    put((lu == AREA["market"]) & (area >= 80), TYP["market"])
    put((lu == AREA["military"]) & (area >= 120), TYP["civic"])
    put((lu == AREA["industrial"]) & (area >= 160), TYP["warehouse"])
    put((lu == AREA["industrial"]) & (area < 160) & (area >= 12), TYP["shed"])
    # towers and mid-rise
    put((height >= 26) & (area >= 220) & (rect >= 0.55), TYP["tower"])
    put((height >= 17) & (area >= 160) & ((lu == AREA["commercial"]) | generic_commercial | ((rc <= 4) & (rd < 40))), TYP["midrise"])
    put((height >= 17) & (area >= 120), TYP["block"])
    put(height >= 17, TYP["block"])
    # large boxes
    put((area >= 1500) & (height <= 14) & (aspect >= 2.8), TYP["warehouse"])
    put((area >= 1500) & (height <= 16) & (generic_commercial | (lu == AREA["commercial"])), TYP["retail"])
    put((area >= 2500) & (height <= 14), TYP["warehouse"])
    # tiny things
    informal = ctx == CTX["informal"]
    shopfront_ctx = (rc <= 10) | (ctx == CTX["commercial"]) | (ctx == CTX["informal"])
    put((area < 20) & road_adj & shopfront_ctx & (u < 0.70), TYP["kiosk"])
    put((area < 20) & informal, TYP["hut"])
    put(area < 20, TYP["shed"])
    put((area < 45) & (height <= 3.8) & (rd < 9) & (rc <= 11) & shopfront_ctx & (u < 0.50), TYP["kiosk"])
    put((area < 45) & (height <= 3.8) & informal, TYP["hut"])
    put((area < 45) & (height <= 3.8), TYP["shed"])
    # mid-height buildings
    mid = (height >= 6.2) & (height < 17)
    p_mixed = np.select([ctx == CTX["commercial"], informal, ctx == CTX["planned"]], [0.80, 0.38, 0.22], 0.10)
    put(mid & (rd < 16) & (rc <= 11) & (area >= 50) & (area <= 900) & (u2 < p_mixed), TYP["mixed"])
    put(generic_commercial & (area >= 120), TYP["mixed"])
    p_unf = np.select([informal, ctx == CTX["planned"], ctx == CTX["sparse"]], [0.24, 0.18, 0.12], 0.05)
    put(mid & (storeys >= 2) & (storeys <= 4) & (area >= 55) & (area <= 450) & (hash_arr(key, 13) < p_unf), TYP["unfinished"])
    put(mid & (area >= 110) & (area <= 520) & ((ctx == CTX["estate"]) | (ctx == CTX["sparse"]) | ((ctx == CTX["planned"]) & (cov_b < 0.26))), TYP["villa"])
    put(mid & (rect >= 0.72) & (area >= 120), TYP["block"])
    put(mid, TYP["compound"])
    # one-storey houses
    put((holes > 0) & (height < 6.2), TYP["compound"])
    put((height < 6.2) & (rd < 8) & (ctx == CTX["commercial"]) & (area >= 40), TYP["mixed"])
    put((height < 6.2) & (area >= 70) & (rect >= 0.80) & (cov_b < 0.30) & (ctx != CTX["informal"]), TYP["bungalow"])
    put((height < 6.2) & (aspect >= 2.4) & (area >= 100), TYP["compound"])
    put((height < 6.2) & (area >= 80) & (rect >= 0.86) & (cov_b < 0.34), TYP["bungalow"])
    put(todo, TYP["compound"])
    typ = typ_c
    typ[typ == GENERIC_HOUSE] = TYP["compound"]
    typ[typ == GENERIC_COMMERCIAL] = TYP["mixed"]
    # tagged-but-generic leftovers (tagged house in the tall/large branches already resolved above)
    print(f"  typology at {time.time() - t0:.0f} s", file=sys.stderr)

    # ------------------------------------------------------------------------------------------ front edge and party walls
    # edges of the quantised outer rings: exactly the rings the packs store (pack.py ring_q), so edge numbers match at runtime
    rings_q = [quantised_outer(p) for p in polys]
    rlen = np.array([len(r) for r in rings_q])
    allq = np.concatenate(rings_q)
    b_of = np.repeat(np.arange(n), rlen)
    rstart = np.r_[0, np.cumsum(rlen)[:-1]]
    edge_no = np.arange(len(allq)) - np.repeat(rstart, rlen)
    vi = np.arange(len(allq))
    nxt = np.where(edge_no + 1 < rlen[b_of], vi + 1, rstart[b_of])
    ex, ey = allq[nxt, 0] - allq[:, 0], allq[nxt, 1] - allq[:, 1]
    el = np.hypot(ex, ey)
    # rings are CCW: the outward normal is to the right of travel
    nxo, nyo = ey / np.maximum(el, 1e-6), -ex / np.maximum(el, 1e-6)
    ok = el >= 2.0
    score = nxo * dirx[b_of] + nyo * diry[b_of]
    score = np.where(ok, score + 0.15 * np.minimum(el, 20.0) / 20.0, -9.0)
    best = np.full(n, -9.0)
    np.maximum.at(best, b_of, score)
    cand = np.flatnonzero((score >= best[b_of] - 1e-12) & ok)
    front = np.full(n, 255, np.uint8)
    front[b_of[cand][::-1]] = np.minimum(edge_no[cand][::-1], 254).astype(np.uint8)    # the first best edge wins
    front[(rd > 40) | (best < 0.2)] = 255
    rdd = np.minimum(255, np.round(np.minimum(rd, 127.0) * 2)).astype(np.uint8)
    rdd[rd >= 120] = 255
    # party walls: an edge whose midpoint lies within 30 cm of another building (terraces, shared compound walls)
    sel = np.flatnonzero((el >= 1.0) & (edge_no < 16))
    mids = shapely.points((allq[sel, 0] + allq[nxt[sel], 0]) / 2, (allq[sel, 1] + allq[nxt[sel], 1]) / 2)
    pi, bi = shapely.STRtree(polys).query(mids, predicate="dwithin", distance=0.3)
    other = bi != b_of[sel][pi]
    pe = np.unique(sel[pi[other]])
    party = np.zeros(n, np.uint16)
    np.bitwise_or.at(party, b_of[pe], (1 << edge_no[pe]).astype(np.uint16))
    print(f"  front edges and party walls at {time.time() - t0:.0f} s: {int((front != 255).sum())} fronts, "
          f"{int((party != 0).sum())} buildings with party walls", file=sys.stderr)

    # ------------------------------------------------------------------------------------------ flags
    fl = np.zeros(n, np.uint8)
    fl[(typ == TYP["mixed"]) | (typ == TYP["kiosk"]) | (typ == TYP["market"])] |= FL_SHOP
    fl[~((rd < 12) & (front != 255))] &= ~np.uint8(FL_SHOP)
    fl[holes > 0] |= FL_COURT

    # ------------------------------------------------------------------------------------------ neighbour-aware colours
    pal = neighbour_palettes(n, cx, cy, polys, key, hsrc)
    wall_i, roof_i, viol = pal

    # ------------------------------------------------------------------------------------------ final heights
    new_height = height.copy()
    guess = hsrc == 3
    storey = np.where(np.isin(typ, [TYP["hotel"], TYP["midrise"], TYP["tower"], TYP["retail"], TYP["civic"], TYP["school"], TYP["hospital"]]), 3.5, 3.0)
    rnd = hash_arr(key, 14)
    use_nb = guess & (hk_cnt_b >= 5) & np.isin(typ, [TYP["compound"], TYP["bungalow"], TYP["villa"], TYP["block"], TYP["mixed"], TYP["unfinished"], TYP["midrise"]])
    lv_nb = np.clip(np.round((hk_mean_b - 0.8) / 3.0 + (rnd - 0.5) * 1.2), 1, 6)
    cap = np.select([typ == TYP["compound"], typ == TYP["bungalow"], typ == TYP["villa"], typ == TYP["unfinished"]], [2, 2, 3, 4], 8)
    lv_nb = np.minimum(lv_nb, cap)
    lv_nb = np.where(typ == TYP["unfinished"], np.maximum(lv_nb, 2), lv_nb)
    lv_nb = np.where(typ == TYP["block"], np.maximum(lv_nb, 2), lv_nb)
    new_height[use_nb] = (lv_nb * storey + 0.8)[use_nb]
    new_height[guess & (typ == TYP["tower"])] = np.maximum(new_height[guess & (typ == TYP["tower"])], 28.0)
    new_height[guess & np.isin(typ, [TYP["kiosk"], TYP["hut"], TYP["shed"], TYP["carport"]])] = np.minimum(
        new_height[guess & np.isin(typ, [TYP["kiosk"], TYP["hut"], TYP["shed"], TYP["carport"]])], 3.4)
    levels_new = np.maximum(1, np.round((new_height - 0.8) / storey)).astype(np.int64)
    changed = int((np.abs(new_height - height) > 0.05).sum())

    # ------------------------------------------------------------------------------------------ write
    names = {v: k for k, v in TYP.items()}
    for i, b in enumerate(B):
        b["typ"] = int(typ[i]); b["ctx"] = int(ctx[i]); b["front"] = int(front[i]); b["rdd"] = int(rdd[i])
        b["fl"] = int(fl[i]); b["pal"] = int(wall_i[i] | (roof_i[i] << 4)); b["party"] = int(party[i])
        if guess[i] and new_height[i] != height[i]:
            b["height"] = float(new_height[i])
            b["levels_est"] = int(levels_new[i])
        elif not b["levels"] and guess[i]:
            b["levels_est"] = int(levels_new[i])
    cnt_typ = Counter(names[int(t)] for t in typ)
    cnt_ctx = Counter({v: int((ctx == c).sum()) for v, c in CTX.items()})
    d["stats"]["typology"] = {"types": dict(cnt_typ.most_common()), "contexts": dict(cnt_ctx),
                              "tagged_types": int(tagged.sum()), "neighbour_heights": int(use_nb.sum()), "heights_changed": changed,
                              "variety_violations": viol}
    tmp = STAGE / "buildings_t.pkl.tmp"
    with open(tmp, "wb") as f:
        pickle.dump(d, f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.replace(STAGE / "buildings_t.pkl")
    print(f"typology: {dict(cnt_typ.most_common())}\n  contexts {dict(cnt_ctx)}\n  variety violations {viol}; heights refined {int(use_nb.sum())} "
          f"in {time.time() - t0:.0f} s", file=sys.stderr)


def neighbour_palettes(n: int, cx, cy, polys, key, hsrc, k_wall: int = 16, k_roof: int = 12) -> tuple[np.ndarray, np.ndarray, dict]:
    """Greedy colouring of the 3 m neighbour graph: no two neighbours share a wall index and none share a roof index."""
    t0 = time.time()
    tree = cKDTree(np.column_stack((cx, cy)))
    pairs = tree.query_pairs(r=14.0, output_type="ndarray")
    a, b = pairs[:, 0], pairs[:, 1]
    dist = shapely.distance(polys[a], polys[b])
    near = dist <= 3.0
    a, b = a[near], b[near]
    deg = np.bincount(np.r_[a, b], minlength=n)
    # CSR adjacency
    src_i = np.r_[a, b]; dst_i = np.r_[b, a]
    order = np.argsort(src_i, kind="stable")
    dst_sorted = dst_i[order]
    ptr = np.r_[0, np.cumsum(np.bincount(src_i, minlength=n))]
    pref_w = (hash_arr(key, 21) * k_wall).astype(np.int64)
    pref_r = (hash_arr(key, 22) * k_roof).astype(np.int64)
    step_w = 1 + (hash_arr(key, 23) * 6).astype(np.int64) * 2          # odd steps are coprime with 16
    step_r = np.array([1, 5, 7, 11])[(hash_arr(key, 24) * 4).astype(np.int64)]
    wall = np.full(n, -1, np.int64)
    roof = np.full(n, -1, np.int64)
    # busiest buildings first: they have the fewest free colours
    for i in np.lexsort((key, -deg)):
        nb = dst_sorted[ptr[i]:ptr[i + 1]]
        if len(nb):
            usedw = set(wall[nb][wall[nb] >= 0].tolist())
            usedr = set(roof[nb][roof[nb] >= 0].tolist())
        else:
            usedw = usedr = ()
        c = int(pref_w[i]); s = int(step_w[i])
        for _ in range(k_wall):
            if c not in usedw:
                break
            c = (c + s) % k_wall
        wall[i] = c
        c = int(pref_r[i]); s = int(step_r[i])
        for _ in range(k_roof):
            if c not in usedr:
                break
            c = (c + s) % k_roof
        roof[i] = c
    vw = int((wall[a] == wall[b]).sum()); vr = int((roof[a] == roof[b]).sum()); vboth = int(((wall[a] == wall[b]) & (roof[a] == roof[b])).sum())
    viol = {"adjacent_pairs": int(len(a)), "same_wall": vw, "same_roof": vr, "same_both": vboth, "max_degree": int(deg.max()),
            "buildings_over_16_neighbours": int((deg > 16).sum())}
    print(f"  palettes: {viol} in {time.time() - t0:.0f} s", file=sys.stderr)
    return wall.astype(np.uint8), roof.astype(np.uint8), viol


if __name__ == "__main__":
    run()
