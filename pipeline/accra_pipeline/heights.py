"""Stage 4: building heights -> cache/stage/buildings_h.pkl

Order (docs/ARCHITECTURE.md §5.3): OSM height -> OSM levels -> Open Buildings 2.5D raster (calibrated against the
OSM buildings that carry building:levels) -> deterministic guess from type and area.
"""
from __future__ import annotations

import json
import pickle
import sys
import time
from collections import Counter

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.windows import Window

from .common import BTYPE, hash32
from .fetch import CACHE, HEIGHTS_YEAR
from .frame import DETAIL, PACK, REGION

STAGE = CACHE / "stage"
# the first city's raster, then the east's (fetch heights25d_east); both on the local grid at 2 m
RASTERS = [CACHE / "openbuildings" / "temporal" / f"heights_{HEIGHTS_YEAR}_2m{s}.tif" for s in ("", "_east")]
RES = 2.0
MIN_PRESENCE = 0.5
ROOF_ALLOWANCE = 0.8      # metres above the top storey slab (parapet / average pitched roof)

# storey height (m) by type code; default 3.0
STOREY = {BTYPE["commercial"]: 3.5, BTYPE["office"]: 3.6, BTYPE["retail"]: 3.8, BTYPE["hotel"]: 3.3,
          BTYPE["civic"]: 3.6, BTYPE["hospital"]: 3.6, BTYPE["school"]: 3.4, BTYPE["industrial"]: 6.0,
          BTYPE["church"]: 7.0, BTYPE["mosque"]: 5.0, BTYPE["stadium"]: 12.0, BTYPE["transport"]: 6.0}
# (min, max) storeys for the deterministic guess, by type code
GUESS = {BTYPE["house"]: (1, 2), BTYPE["apartments"]: (3, 5), BTYPE["commercial"]: (2, 4), BTYPE["kiosk"]: (1, 1),
         BTYPE["industrial"]: (1, 1), BTYPE["church"]: (1, 1), BTYPE["mosque"]: (1, 2), BTYPE["school"]: (1, 2),
         BTYPE["hospital"]: (2, 3), BTYPE["hotel"]: (3, 6), BTYPE["civic"]: (2, 3), BTYPE["shed"]: (1, 1),
         BTYPE["roof"]: (1, 1), BTYPE["construction"]: (1, 2), BTYPE["office"]: (3, 6), BTYPE["retail"]: (1, 2),
         BTYPE["mixed"]: (2, 3)}

H_TAG, H_LEVELS, H_RASTER, H_GUESS = 0, 1, 2, 3


def sample_raster(buildings: list[dict]) -> np.ndarray:
    """p75 of building_height inside each (eroded) footprint where presence >= 0.5; NaN when unavailable."""
    out = np.full(len(buildings), np.nan, np.float32)
    cnt = np.zeros(len(buildings), np.int32)
    cx = np.array([b["cx"] for b in buildings]); cy = np.array([b["cy"] for b in buildings])
    px = np.floor((cx - DETAIL[0]) / PACK).astype(int); py = np.floor((cy - DETAIL[1]) / PACK).astype(int)
    margin = 60.0
    # the first city's buildings read its raster alone (as before the east came), the east's both
    r0 = REGION[0]
    first = ((cx >= r0[0]) & (cx < r0[2]) & (cy >= r0[1]) & (cy < r0[3])).astype(int)
    srcs = [rasterio.open(p) for p in RASTERS if p.exists()]
    try:
        for (i, j, g) in sorted(set(zip(px.tolist(), py.tolist(), first.tolist()))):
            idx = np.flatnonzero((px == i) & (py == j) & (first == g))
            x0 = DETAIL[0] + i * PACK - margin; y1 = DETAIL[1] + (j + 1) * PACK + margin
            ncol = nrow = int(round((PACK + 2 * margin) / RES))
            h = pr = tr = None
            for ds in (srcs[:1] if g else srcs):     # each at its own origin; where both have a building, the first wins
                col0 = int(round((x0 - ds.transform.c) / RES)); row0 = int(round((ds.transform.f - y1) / RES))
                win = Window(col0, row0, ncol, nrow)
                if col0 >= ds.width or row0 >= ds.height or col0 + ncol <= 0 or row0 + nrow <= 0:
                    continue
                hh = ds.read(1, window=win, boundless=True, fill_value=0)
                pp = ds.read(2, window=win, boundless=True, fill_value=0)
                if h is None:
                    h, pr, tr = hh, pp, ds.window_transform(win)
                else:
                    take = (pr < MIN_PRESENCE) & (pp >= MIN_PRESENCE)
                    h, pr = np.where(take, hh, h), np.where(take, pp, pr)
            if h is None:
                continue
            shapes = []
            for k in idx:
                p = buildings[k]["poly"]
                e = p.buffer(-1.0)
                if e.is_empty or e.area < 4.0:
                    e = p
                shapes.append((e, int(k) + 1))
            lab = rasterize(shapes, out_shape=(nrow, ncol), transform=tr, fill=0, dtype="int32")
            m = (lab > 0) & (pr >= MIN_PRESENCE) & (h > 0)
            L = lab[m] - 1
            V = h[m]
            if not len(L):
                continue
            order = np.lexsort((V, L))
            L, V = L[order], V[order]
            u, start, n = np.unique(L, return_index=True, return_counts=True)
            q = start + np.floor(0.75 * (n - 1)).astype(int)
            out[u] = V[q]
            cnt[u] = n
    finally:
        for ds in srcs:
            ds.close()
    out[cnt < 2] = np.nan
    return out


def run() -> None:
    t0 = time.time()
    with open(STAGE / "buildings.pkl", "rb") as f:
        d = pickle.load(f)
    B = d["buildings"]
    raster = sample_raster(B)
    print(f"  raster sampled for {np.isfinite(raster).sum()} of {len(B)} buildings in {time.time() - t0:.0f} s",
          file=sys.stderr)

    # ---------------------------------------------------------------- calibration against OSM levels
    lv = np.array([b["levels"] or 0 for b in B], np.float32)
    has_h = np.array([b["height"] is not None for b in B])
    st = np.array([STOREY.get(b["type"], 3.0) for b in B], np.float32)
    calib = (lv >= 1) & (lv <= 12) & ~has_h & np.isfinite(raster)
    # the curve is fitted on the first city's pairs alone: it was set there before the east came (15 Oct 2026), and
    # the east's few tall OSM-levelled buildings would move it and with it every raster height of the first city
    r0 = REGION[0]
    cxa = np.array([b["cx"] for b in B]); cya = np.array([b["cy"] for b in B])
    calib &= (cxa >= r0[0]) & (cxa < r0[2]) & (cya >= r0[1]) & (cya < r0[3])
    target = lv * st + ROOF_ALLOWANCE
    rv, tv = raster[calib], target[calib]
    # Monotonic piecewise-linear map through the per-level medians. A least-squares line would be dominated by the
    # ~17k one-storey pairs and attenuated by raster noise (slope ~0.5 squashed a 20 m tower to 11.6 m).
    per_level = {}
    kr, kt = [2.5], [3.0]                                   # anchor for very low readings (sheds, kiosks)
    for l in range(1, 13):
        m = (lv == l) & calib
        if m.sum() >= 20:
            med_r = float(np.median(raster[m]))
            med_t = float(np.median(target[m]))
            per_level[l] = {"n": int(m.sum()), "raster_median": round(med_r, 2), "target": round(med_t, 2)}
            if med_r > kr[-1] and med_t > kt[-1]:
                kr.append(med_r)
                kt.append(med_t)
    tail = 1.1                                              # beyond the last knot: proportional, slightly stretched

    def calibrate(r):
        r = np.asarray(r, np.float64)
        out = np.interp(r, kr, kt)
        hi = r > kr[-1]
        out[hi] = kt[-1] + tail * (r[hi] - kr[-1])
        return out

    mae_raw = float(np.mean(np.abs(rv - tv)))
    mae_cal = float(np.mean(np.abs(calibrate(rv) - tv)))
    calibration = {"pairs": int(calib.sum()), "knots_raster": [round(v, 2) for v in kr],
                   "knots_height": [round(v, 2) for v in kt], "tail_slope": tail,
                   "mae_raw_m": round(mae_raw, 2), "mae_calibrated_m": round(mae_cal, 2), "per_level": per_level}
    cal_all = calibrate(np.nan_to_num(raster, nan=0.0))
    print(f"  calibration: {json.dumps(calibration)}", file=sys.stderr)

    # ---------------------------------------------------------------- resolve
    src_count = Counter()
    for k, bd in enumerate(B):
        storey = STOREY.get(bd["type"], 3.0)
        base = bd["min_height"] or ((bd["min_level"] or 0) * storey)
        if bd["height"] is not None:
            h, s = bd["height"], H_TAG
        elif bd["levels"]:
            h, s = (bd["levels"] + (bd["roof_levels"] or 0)) * storey + ROOF_ALLOWANCE, H_LEVELS
        elif np.isfinite(raster[k]):
            h, s = max(2.6, float(cal_all[k])), H_RASTER
        else:
            lo, hi = GUESS.get(bd["type"], (1, 1) if bd["poly"].area < 60 else (1, 2) if bd["poly"].area < 250 else (1, 3))
            r = hash32(bd["key"] ^ 0x5BD1E995) / 4294967296.0
            n = lo + int(r * (hi - lo + 1))
            h, s = n * storey + ROOF_ALLOWANCE * 0.5, H_GUESS
        h = max(h, base + 1.0)
        bd["height"], bd["min_height"], bd["hsrc"] = float(h), float(base), s
        if not bd["levels"]:
            bd["levels_est"] = max(1, int(round((h - base - ROOF_ALLOWANCE) / storey)))
        else:
            bd["levels_est"] = int(bd["levels"])
        src_count[s] += 1
    names = {H_TAG: "osm_height", H_LEVELS: "osm_levels", H_RASTER: "open_buildings_2_5d", H_GUESS: "type_guess"}
    hstats = {names[k]: v for k, v in sorted(src_count.items())}
    d["stats"]["height_sources"] = hstats
    d["stats"]["height_calibration"] = calibration
    with open(STAGE / "buildings_h.pkl", "wb") as f:
        pickle.dump(d, f, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"heights: {hstats} in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
