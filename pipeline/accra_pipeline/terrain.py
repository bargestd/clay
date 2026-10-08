"""Stage: terrain -> cache/stage/terrain.npz (M3)

Heights
  detail: 1024 x 640 at 31.25 m over the detail domain (Copernicus GLO-30 is ~30 m)
  ring:   1280 x 1280 at 62.5 m over +-40 km for the horizon; inside the detail domain it carries the detail terrain, and
          just outside it is pulled onto the detail terrain's edge so the two meet without a step
Bare earth (GLO-30 is a radar surface model: it sees roofs and tree canopy)
  1. built volume removed: 2.5D building height x presence in the detail domain, Open Buildings v3 area x 4.5 m in the
     ring (no 2.5D there); a 30 m cell reads roughly as the area-weighted mean of roofs and ground
  2. tree cover (WorldCover) masked and inpainted from the surrounding ground
  3. progressive morphological filter for what is left (big roofs, stands, tanks), then a gentle blur
Hydro flattening: the sea below 0 m with a shelving bottom; land never below 0.4 m; lagoons, the reservoir and ponds
  flat at their shoreline level (kept in `water` for M7); rivers descend monotonically along their course.
Runway flattening: every runway, taxiway and apron on a fitted plane or profile, blended into the surroundings.
Land cover: WorldCover classes at 20 m (detail) and 62.5 m (ring); building coverage at 20 m (detail) and 62.5 m (ring).
"""
from __future__ import annotations

import json
import math
import pickle
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage
from shapely.geometry import LineString, Point

from .fetch import CACHE, DEM_TILES, HEIGHTS_YEAR, OB_V3_TILE, WC_TILES
from .frame import DETAIL, PROJ4, RING

STAGE = CACHE / "stage"
DETAIL_RES = 31.25
RING_RES = 62.5
LC_RES = 20.0
RING_BUILT_H = 4.5            # assumed mean building height in the ring (no 2.5D data there)
VOL_K = 0.85                  # fraction of the built volume the radar DSM carries

# WorldCover 2021 codes -> our compact classes
WC = {10: 1, 20: 2, 30: 3, 40: 4, 50: 5, 60: 6, 70: 7, 80: 8, 90: 9, 95: 10, 100: 11}
LC_NAMES = ["none", "tree", "shrub", "grass", "crop", "built", "bare", "snow", "water", "wetland", "mangrove", "moss"]
LC_SEA = 12   # water connected to the open sea


def warp(srcs: list[Path], dst: Path, bounds, res: float, resampling: str, dtype: str = "Float32") -> np.ndarray:
    vrt = dst.with_suffix(".vrt")
    subprocess.run(["gdalbuildvrt", "-q", "-overwrite", str(vrt), *map(str, srcs)], check=True)
    subprocess.run(["gdalwarp", "-q", "-overwrite", "-t_srs", PROJ4, "-te", *map(str, bounds), "-tr", str(res), str(res),
                    "-r", resampling, "-ot", dtype, "-co", "COMPRESS=DEFLATE", str(vrt), str(dst)], check=True)
    with rasterio.open(dst) as ds:
        return ds.read(1)


def grid_transform(bounds, res):
    return from_origin(bounds[0], bounds[3], res, res)


def sea_mask(lc: np.ndarray, dsm: np.ndarray | None = None) -> np.ndarray:
    """Water connected to the southern edge (Gulf of Guinea). WorldCover stops a little offshore, so no-data cells at
    sea level count as water too."""
    water = lc == 8
    if dsm is not None:
        water |= (lc == 0) & (dsm <= 1.0)
    lab, n = ndimage.label(water)
    south = np.unique(lab[-1, :])
    return np.isin(lab, south[south > 0])


def inpaint(z: np.ndarray, valid: np.ndarray, iters: int = 400) -> np.ndarray:
    """Fill invalid cells by iterated neighbourhood averaging (membrane interpolation)."""
    out = z.copy()
    if valid.all():
        return out
    idx = ndimage.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    out = out[tuple(idx)]
    hole = ~valid
    for _ in range(iters):
        avg = ndimage.uniform_filter(out, size=3)
        out[hole] = avg[hole]
    return out


def pmf(z: np.ndarray, res: float, windows=(3, 5, 9), slope: float = 0.2, dh0: float = 0.5, dh_max: float = 6.0) -> np.ndarray:
    """Progressive morphological filter (Zhang et al. 2003) on a grid: cells standing more than a slope-dependent
    threshold above the opened surface are non-ground. Returns the ground mask."""
    surface = z.copy()
    non = np.zeros(z.shape, bool)
    prev = 1
    for w in windows:
        opened = ndimage.grey_opening(surface, size=(w, w))
        dh = min(dh_max, dh0 + slope * (w - prev) * res)
        non |= (surface - opened) > dh
        surface = opened
        prev = w
    return ~non


def bare_earth(dsm: np.ndarray, vol: np.ndarray, tree: np.ndarray, sea: np.ndarray, res: float, windows) -> np.ndarray:
    z = dsm.astype(np.float32)
    # 1) built volume; bare earth can't be below the local DSM minimum (tall blocks are only partly in a 30 m cell)
    floor = ndimage.grey_erosion(z, size=(5, 5))
    z = np.clip(z - VOL_K * vol, floor, z)
    # 2) tree canopy
    z = inpaint(z, ~tree & ~sea)
    # 3) what is left: progressive morphological filter, inpaint the non-ground, blur gently
    ground = pmf(z, res, windows) | sea
    z = inpaint(z, ground, iters=200)
    return ndimage.gaussian_filter(z, sigma=0.7)


# ------------------------------------------------------------------------------------------- hydro
def hydro(z: np.ndarray, sea: np.ndarray, bounds, res: float, water_polys: list, river_lines: list) -> tuple[np.ndarray, list]:
    """Sea, inland water and rivers. Returns heights and the inland water bodies (level, area, name) for M7."""
    z = z.copy()
    # the sea shelves away from the shore; land never dips below the water plane
    d_sea = ndimage.distance_transform_edt(sea) * res
    z[sea] = np.minimum(z[sea], -0.3 - 0.02 * d_sea[sea])
    z = np.maximum(z, -12.0)
    z[~sea] = np.maximum(z[~sea], 0.4)
    # inland water: flat at the shoreline level, banks a little above it
    tf = grid_transform(bounds, res)
    bodies = []
    for key, name, kind, poly in water_polys:
        m = rasterize([(poly, 1)], out_shape=z.shape, transform=tf, fill=0, dtype="uint8", all_touched=False).astype(bool)
        m &= ~sea
        if m.sum() < 3:
            continue
        shore = ndimage.binary_dilation(m, iterations=2) & ~m & ~sea
        if not shore.any():
            continue
        level = float(np.percentile(z[shore], 20))
        z[m] = level - 0.3
        z[shore] = np.maximum(z[shore], level + 0.25)
        c = poly.representative_point()
        bodies.append({"osm": key, "name": name, "kind": kind, "level": round(level, 2), "area_m2": round(poly.area),
                       "x": round(c.x, 1), "y": round(c.y, 1)})
    # rivers: never climb along their course (bridges and DSM noise make dams in the profile)
    for line in river_lines:
        L = line.length
        if L < 3 * res:
            continue
        s = np.arange(0, L, res * 0.5)
        pts = np.array([line.interpolate(v).coords[0] for v in s])
        i = np.clip(((pts[:, 0] - bounds[0]) / res).astype(int), 0, z.shape[1] - 1)
        j = np.clip(((bounds[3] - pts[:, 1]) / res).astype(int), 0, z.shape[0] - 1)
        h = z[j, i]
        # flow towards the lower end
        if h[0] < h[-1]:
            i, j, h = i[::-1], j[::-1], h[::-1]
        prof = np.minimum.accumulate(h)
        z[j, i] = np.minimum(z[j, i], prof)
    return z, bodies


# ------------------------------------------------------------------------------------------- airfield
def flatten_airfield(z: np.ndarray, bounds, res: float, lines: list, aprons: list) -> tuple[np.ndarray, list]:
    """Runways and taxiways on a fitted straight profile (gradient within 1%), aprons on a fitted plane; each blended into
    the surroundings over a band. Returns heights and a report."""
    z = z.copy()
    ny, nx = z.shape
    xs = bounds[0] + (np.arange(nx) + 0.5) * res
    ys = bounds[3] - (np.arange(ny) + 0.5) * res
    X, Y = np.meshgrid(xs, ys)
    tf = grid_transform(bounds, res)
    report = []

    def sample(px, py):
        i = np.clip(((px - bounds[0]) / res - 0.5), 0, nx - 1.001)
        j = np.clip(((bounds[3] - py) / res - 0.5), 0, ny - 1.001)
        return ndimage.map_coordinates(z, [j, i], order=1)

    def blend(core_poly, target: np.ndarray, band: float):
        core = rasterize([(core_poly, 1)], out_shape=z.shape, transform=tf, fill=0, dtype="uint8", all_touched=True).astype(bool)
        if not core.any():
            return
        d = ndimage.distance_transform_edt(~core) * res
        w = np.clip(d / band, 0, 1)
        w = w * w * (3 - 2 * w)
        zone = d < band
        z[zone] = target[zone] * (1 - w[zone]) + z[zone] * w[zone]

    for kind, line, width in lines:
        L = line.length
        if L < 200:
            continue
        s = np.linspace(0, L, max(8, int(L / 20)))
        pts = np.array([line.interpolate(v).coords[0] for v in s])
        h = sample(pts[:, 0], pts[:, 1])
        b, a = np.polyfit(s, h, 1)
        b = float(np.clip(b, -0.01, 0.01))
        a = float(np.mean(h - b * s))
        # profile value for the cells around the line (projection onto the centreline)
        band = 150.0 if kind == "runway" else 60.0
        x0, y0, x1, y1 = line.buffer(width / 2 + band + 60).bounds
        ci0, ci1 = max(0, int((x0 - bounds[0]) / res)), min(nx, int((x1 - bounds[0]) / res) + 1)
        cj0, cj1 = max(0, int((bounds[3] - y1) / res)), min(ny, int((bounds[3] - y0) / res) + 1)
        target = z.copy()
        win = (slice(cj0, cj1), slice(ci0, ci1))
        target[win] = a + b * shapely.line_locate_point(line, shapely.points(X[win].ravel(), Y[win].ravel())).reshape(X[win].shape)
        core = line.buffer(width / 2 + (25 if kind == "runway" else 12), cap_style="flat")
        blend(core, target, band)
        report.append({"kind": kind, "length_m": round(L), "start_m": round(a, 2), "gradient_pct": round(b * 100, 3),
                       "fit_rms_m": round(float(np.sqrt(np.mean((h - (a + b * s)) ** 2))), 2)})
    for key, poly in aprons:
        m = rasterize([(poly, 1)], out_shape=z.shape, transform=tf, fill=0, dtype="uint8", all_touched=True).astype(bool)
        if m.sum() < 4:
            continue
        A = np.c_[X[m], Y[m], np.ones(m.sum())]
        coef, *_ = np.linalg.lstsq(A, z[m], rcond=None)
        target = coef[0] * X + coef[1] * Y + coef[2]
        blend(poly.buffer(10), target, 60.0)
        report.append({"kind": "apron", "osm": key, "cells": int(m.sum())})
    return z, report


# ------------------------------------------------------------------------------------------- ring built-up coverage
def ring_coverage() -> np.ndarray:
    """Open Buildings v3 footprint area per 62.5 m ring cell (from centroids + areas, no polygon parsing)."""
    import duckdb
    from .frame import ring_lonlat_bounds
    src = CACHE / "openbuildings" / f"{OB_V3_TILE}_buildings.csv.gz"
    w, s, e, n = ring_lonlat_bounds()
    con = duckdb.connect()
    con.execute("SET threads TO 8")
    rows = con.execute(f"""
        SELECT longitude, latitude, area_in_meters FROM read_csv('{src}', header = true, compression = 'gzip',
            columns = {{'latitude': 'DOUBLE', 'longitude': 'DOUBLE', 'area_in_meters': 'DOUBLE', 'confidence': 'DOUBLE',
                        'geometry': 'VARCHAR', 'full_plus_code': 'VARCHAR'}})
        WHERE latitude BETWEEN {s} AND {n} AND longitude BETWEEN {w} AND {e} AND confidence >= 0.7
    """).fetchnumpy()
    tr = Transformer.from_crs("EPSG:4326", PROJ4, always_xy=True)
    x, y = tr.transform(rows["longitude"], rows["latitude"])
    nx = ny = int((RING[2] - RING[0]) / RING_RES)
    i = ((np.asarray(x) - RING[0]) / RING_RES).astype(int)
    j = ((RING[3] - np.asarray(y)) / RING_RES).astype(int)
    ok = (i >= 0) & (i < nx) & (j >= 0) & (j < ny)
    acc = np.bincount(j[ok] * nx + i[ok], weights=rows["area_in_meters"][ok], minlength=nx * ny).reshape(ny, nx)
    return np.clip(acc / (RING_RES * RING_RES), 0, 1).astype(np.float32)


def run() -> None:
    t0 = time.time()
    tmp = STAGE / "rasters"
    tmp.mkdir(parents=True, exist_ok=True)
    dems = [CACHE / "dem" / f"{t}.tif" for t in DEM_TILES]
    wcs = [CACHE / "worldcover" / f"ESA_WorldCover_10m_2021_v200_{t}_Map.tif" for t in WC_TILES]

    dsm = warp(dems, tmp / "dsm_detail.tif", DETAIL, DETAIL_RES, "cubic")
    dsm_r = warp(dems, tmp / "dsm_ring.tif", RING, RING_RES, "average")
    lc_d = warp(wcs, tmp / "lc_detail.tif", DETAIL, LC_RES, "mode", "Byte")
    lc_dt = warp(wcs, tmp / "lc_detail_dem.tif", DETAIL, DETAIL_RES, "mode", "Byte")
    lc_r = warp(wcs, tmp / "lc_ring.tif", RING, RING_RES, "mode", "Byte")
    lut = np.zeros(256, np.uint8)
    for code, cls in WC.items():
        lut[code] = cls
    lc_d, lc_dt, lc_r = lut[lc_d], lut[lc_dt], lut[lc_r]
    lc_d[sea_mask(lc_d)] = LC_SEA
    sea_r = sea_mask(lc_r, dsm_r)
    lc_r[sea_r] = LC_SEA
    sea_dt = sea_mask(lc_dt, dsm)
    print(f"  warped DEM and land cover in {time.time() - t0:.0f} s", file=sys.stderr)

    # ---------------------------------------------------------------- building coverage + built volume (detail)
    with open(STAGE / "buildings.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    polys = [b["poly"] for b in B]
    ny, nx = int((DETAIL[3] - DETAIL[1]) / LC_RES), int((DETAIL[2] - DETAIL[0]) / LC_RES)
    sub = 8   # rasterise at 2.5 m, then block-average to 20 m
    fine = rasterize(((p, 1) for p in polys), out_shape=(ny * sub, nx * sub),
                     transform=grid_transform(DETAIL, LC_RES / sub), fill=0, dtype="uint8")
    cover20 = fine.reshape(ny, sub, nx, sub).mean(axis=(1, 3)).astype(np.float32)
    del fine
    h25 = CACHE / "openbuildings" / "temporal" / f"heights_{HEIGHTS_YEAR}_2m.tif"
    with rasterio.open(h25) as ds:
        h = ds.read(1)
        pr = ds.read(2)
    vol = np.where(pr >= 0.5, h, 0).astype(np.float32)   # 2 m cells
    del h, pr
    k = int(round(DETAIL_RES / 2.0))
    vol_s = ndimage.uniform_filter(vol, size=k)
    zy, zx = dsm.shape[0] / vol.shape[0], dsm.shape[1] / vol.shape[1]
    vol_dem = ndimage.zoom(vol_s, (zy, zx), order=1)[: dsm.shape[0], : dsm.shape[1]]
    del vol, vol_s

    # ---------------------------------------------------------------- bare earth
    tree_d = ndimage.binary_dilation(lc_dt == 1, iterations=1)
    tree_d &= ndimage.uniform_filter((lc_dt == 1).astype(np.float32), size=3) > 0.5
    dtm = bare_earth(dsm, vol_dem, tree_d, sea_dt, DETAIL_RES, windows=(3, 5, 9))
    cover_r = ring_coverage()
    tree_r = (lc_r == 1) & (ndimage.uniform_filter((lc_r == 1).astype(np.float32), size=3) > 0.5)
    ring = bare_earth(dsm_r, cover_r * RING_BUILT_H, tree_r, sea_r, RING_RES, windows=(3, 5))
    print(f"  bare earth ({time.time() - t0:.0f} s): DSM-DTM mean {np.mean(dsm - dtm):.2f} m, "
          f"ring built cells {(cover_r > 0.1).sum()}", file=sys.stderr)

    # ---------------------------------------------------------------- hydro + airfield (detail)
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    WATER_KINDS = {"lake", "reservoir", "lagoon", "pond", "basin", "river", "canal", "oxbow", "fishpond", "salt_pond"}
    water_polys = []
    for key, t, g in osm["areas"]:
        if g.is_empty or g.area < 1500:
            continue
        kind = None
        if t.get("natural") == "water":
            kind = t.get("water") or "water"
        elif t.get("landuse") in ("reservoir", "basin", "salt_pond") or t.get("waterway") == "riverbank":
            kind = t.get("landuse") or "river"
        if kind and (kind in WATER_KINDS or kind == "water"):
            water_polys.append((key, t.get("name"), kind, shapely.make_valid(g)))
    rivers = [LineString(xy) for kind, wid, t, xy, ids in osm["lines"]
              if kind == "waterway" and t.get("waterway") in ("river", "canal") and len(xy) >= 2]
    dtm, bodies = hydro(dtm, sea_dt, DETAIL, DETAIL_RES, water_polys, rivers)
    air_lines = []
    for kind, wid, t, xy, ids in osm["lines"]:
        if kind == "aeroway" and t.get("aeroway") in ("runway", "taxiway") and len(xy) >= 2:
            from .common import parse_length
            wdt = parse_length(t.get("width")) or (45.0 if t.get("aeroway") == "runway" else 23.0)
            air_lines.append((t.get("aeroway"), LineString(xy), wdt))
    aprons = [(key, shapely.make_valid(g)) for key, t, g in osm["areas"] if t.get("aeroway") == "apron"]
    dtm, air = flatten_airfield(dtm, DETAIL, DETAIL_RES, air_lines, aprons)
    ring, _ = hydro(ring, sea_r, RING, RING_RES, [w for w in water_polys if w[3].area > 20000], [])

    # ---------------------------------------------------------------- ring meets the detail terrain
    # inside the detail domain the ring is the detail terrain (2x2 means); outside, the difference at the edge is carried
    # out and faded over 2 km so there is no step at the seam
    i0 = int(round((DETAIL[0] - RING[0]) / RING_RES)); j0 = int(round((RING[3] - DETAIL[3]) / RING_RES))
    dh, dw = dtm.shape[0] // 2, dtm.shape[1] // 2
    inner = dtm[: dh * 2, : dw * 2].reshape(dh, 2, dw, 2).mean(axis=(1, 3))
    inside = np.zeros(ring.shape, bool)
    inside[j0:j0 + dh, i0:i0 + dw] = True
    diff = np.zeros(ring.shape, np.float32)
    diff[inside] = (inner - ring[j0:j0 + dh, i0:i0 + dw]).ravel()
    d_out, idx = ndimage.distance_transform_edt(~inside, return_indices=True)
    carried = diff[tuple(idx)] * np.exp(-(d_out * RING_RES) / 2000.0)
    ring = ring + np.where(inside, 0, carried)
    ring[inside] = inner.ravel()
    ring[sea_r] = np.minimum(ring[sea_r], -0.3)

    np.savez_compressed(STAGE / "terrain.npz", dsm=dsm.astype(np.float32), dtm=dtm.astype(np.float32),
                        ring=ring.astype(np.float32), lc_detail=lc_d, lc_ring=lc_r, cover20=cover20, vol_dem=vol_dem,
                        cover_ring=cover_r, water=json.dumps(bodies), airfield=json.dumps(air),
                        ring_res=RING_RES, detail_res=DETAIL_RES)
    print(f"terrain: detail {dtm.shape} ({dtm.min():.1f}..{dtm.max():.1f} m), ring {ring.shape} at {RING_RES} m "
          f"({ring.min():.1f}..{ring.max():.1f} m), {len(bodies)} inland water bodies, airfield {air}, "
          f"in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
