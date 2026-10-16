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
Hydro flattening: the sea below 0 m with a shelving bottom (beyond 4 m down: `seabed`); land never below 0.4 m; lagoons, the reservoir and ponds
  flat at their shoreline level (kept in `water` for M7); rivers descend monotonically along their course.
Runway flattening: every runway, taxiway and apron on a fitted plane or profile, blended into the surroundings.
Stadium pitches: the pitch and track inside each stadium flat at the pitch level (10th percentile of the cells over it).
  At 31.25 m the stands' embankments (or what the filter leaves of the stands) spread over the pitch and bury the lower
  seating of the authored stadiums.
Land cover: WorldCover classes at 20 m (detail) and 62.5 m (ring); building coverage at 20 m (detail) and 62.5 m (ring).
Coast field (15.625 m, `coast_field`): a 31.25 m grid can neither hold a smooth waterline (the land / sea cells make a
  staircase) nor the short bluffs at Jamestown, Osu and La (the DEM spreads a 10-15 m bank over 100 m). Four channels
  the runtime reshapes the ground near the sea with (src/gen/terrainSampler.ts coastHeight, mirrored in the shader):
  signed distance to a smooth waterline (the 10 m WorldCover sea, as the ground classes and Sentinel colour see it),
  signed distance to the bluff's mid-height line, and the bluff's top and toe heights (top = toe where there is none).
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

from .fetch import CACHE, DEM_TILES, HEIGHTS_YEAR, OB_V3_FILES, WC_TILES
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


def flatten_stadiums(z: np.ndarray, bounds, res: float, stadiums: list, fields: list) -> tuple[np.ndarray, list]:
    """The pitches and tracks (2500-15000 m2, holes filled) inside each stadium flat at a low percentile of the cells
    over them; the cells touching the pitch (+6 m) take that level, and the runtime's bicubic makes the one-cell ramp
    out of it, which the lower stands cover."""
    z = z.copy()
    tf = grid_transform(bounds, res)
    report = []
    for key, name, st in stadiums:
        inside = [g for g in fields if 2500 <= g.area <= 15000 and st.buffer(5).contains(g.representative_point())]
        if not inside:
            continue
        core = shapely.union_all([shapely.Polygon(p.exterior) for g in inside for p in getattr(g, "geoms", [g])])
        m = rasterize([(core, 1)], out_shape=z.shape, transform=tf, fill=0, dtype="uint8").astype(bool)
        if m.sum() < 2:
            m = rasterize([(core, 1)], out_shape=z.shape, transform=tf, fill=0, dtype="uint8", all_touched=True).astype(bool)
        if not m.any():
            report.append({"stadium": key, "name": name, "skipped": "outside the grid"})
            continue
        level = float(np.percentile(z[m], 10))
        near = rasterize([(core.buffer(6), 1)], out_shape=z.shape, transform=tf, fill=0, dtype="uint8", all_touched=True).astype(bool)
        before = z[near].copy()
        z[near] = level
        report.append({"stadium": key, "name": name, "level_m": round(level, 2), "cells": int(near.sum()),
                       "max_cut_m": round(float(np.max(before - level)), 2), "max_raise_m": round(float(np.max(level - before)), 2)})
    return z, report


# ------------------------------------------------------------------------------------------- ring built-up coverage
# ------------------------------------------------------------------------------------------- coast
COAST_RES = DETAIL_RES / 2          # output grid
COAST_AN = DETAIL_RES / 8           # analysis grid
COAST_EDGE = 300.0                  # the runtime fades the coast model out over this much at the field's edges
# beach profile: keep in step with src/gen/terrainSampler.ts (COAST), which also shapes the bluffs
BEACH_UP, BEACH_DOWN, BEACH_IN, BEACH_OUT = 0.06, 0.035, 20.0, 45.0


def _cr(t):
    t2 = t * t
    t3 = t2 * t
    return [0.5 * (-t3 + 2 * t2 - t), 0.5 * (3 * t3 - 5 * t2 + 2), 0.5 * (-3 * t3 + 4 * t2 + t), 0.5 * (t3 - t2)]


def bicubic_grid(z: np.ndarray, bounds, res: float, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
    """The runtime's Catmull-Rom surface (TerrainSampler.heightAt) on a grid of x columns and y rows."""
    H, W = z.shape
    fx = (xs - bounds[0]) / res - 0.5
    ix = np.floor(fx).astype(int)
    wx = _cr(fx - ix)
    tmp = sum(z[:, np.clip(ix - 1 + a, 0, W - 1)] * wx[a][None, :] for a in range(4))
    fy = (bounds[3] - ys) / res - 0.5
    iy = np.floor(fy).astype(int)
    wy = _cr(fy - iy)
    return sum(tmp[np.clip(iy - 1 + b, 0, H - 1), :] * wy[b][:, None] for b in range(4)).astype(np.float32)


def _smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _signed_dist(inside: np.ndarray, res: float, phi: np.ndarray | None = None) -> np.ndarray:
    """metres, positive inside; within ~15 m of the contour phi / |grad phi| (sub-cell, no staircase)"""
    di = ndimage.distance_transform_edt(inside) * res
    do = ndimage.distance_transform_edt(~inside) * res
    s = np.where(inside, di - 0.5 * res, -(do - 0.5 * res))
    if phi is not None:
        gy, gx = np.gradient(phi, res)
        g = np.hypot(gx, gy)
        near = np.clip(phi / np.maximum(g, 0.02), -40, 40)
        k = (1 - _smoothstep(8, 20, np.abs(s))) * (g > 0.02)
        s = s * (1 - k) + near * k
    return s.astype(np.float32)


def _value_noise(x: np.ndarray, y: np.ndarray, wavelength: float, seed: int) -> np.ndarray:
    """smooth noise in -1..1 on a lattice of `wavelength` metres"""
    rng = np.random.default_rng(seed)
    lat = rng.uniform(-1, 1, (256, 256))
    fx, fy = x / wavelength, y / wavelength
    ix, iy = np.floor(fx).astype(int), np.floor(fy).astype(int)
    tx, ty = fx - ix, fy - iy
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    v = lambda i, j: lat[j % 256, i % 256]
    return (v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx) * (1 - ty) + (v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx) * ty


def coast_field(dtm: np.ndarray) -> dict:
    """The coast field (see the module notes). Returns arrays for terrain.npz: coast (4, h, w) float32 as dw, s, top,
    toe; coast_bounds; and a summary."""
    t0 = time.time()
    # the sea at 31.25 m (as hydro left it) bounds the work and keeps lagoons out of the 10 m sea
    sea_c = dtm < 0
    lab, _ = ndimage.label(sea_c)
    sea_c = np.isin(lab, np.unique(lab[-1, :])[1:])
    near = ndimage.distance_transform_edt(~sea_c) * DETAIL_RES
    js, is_ = np.nonzero((near > 0) & (near < 400))
    inset = 0.0                      # the runtime fades the model out over COAST_EDGE at the field's edges
    x0 = max(DETAIL[0] + inset, DETAIL[0] + is_.min() * DETAIL_RES - 300)
    x1 = min(DETAIL[2] - inset, DETAIL[0] + (is_.max() + 1) * DETAIL_RES + 300)
    y1 = min(DETAIL[3] - inset, DETAIL[3] - js.min() * DETAIL_RES + 300)
    y0 = max(DETAIL[1] + inset, DETAIL[3] - (js.max() + 1) * DETAIL_RES - 300)
    x0 = DETAIL[0] + math.floor((x0 - DETAIL[0]) / COAST_RES) * COAST_RES
    y1 = DETAIL[3] - math.floor((DETAIL[3] - y1) / COAST_RES) * COAST_RES
    nxo, nyo = int((x1 - x0) // COAST_RES), int((y1 - y0) // COAST_RES)
    bounds = (x0, y1 - nyo * COAST_RES, x0 + nxo * COAST_RES, y1)
    k = int(round(COAST_RES / COAST_AN))
    xs = x0 + (np.arange(nxo * k) + 0.5) * COAST_AN
    ys = y1 - (np.arange(nyo * k) + 0.5) * COAST_AN
    XX, YY = np.meshgrid(xs, ys)

    # ---- waterline: the 10 m WorldCover sea (as the ground classes see it) next to the 31.25 m sea, smoothed
    wcs = [CACHE / "worldcover" / f"ESA_WorldCover_10m_2021_v200_{t}_Map.tif" for t in WC_TILES]
    wc = warp(wcs, STAGE / "rasters" / "lc_detail10.tif", DETAIL, 10.0, "near", "Byte")
    sea10 = (wc == 80) | (wc == 0)
    near10 = ndimage.zoom(near, DETAIL_RES / 10.0, order=0)[: wc.shape[0], : wc.shape[1]]
    sea10 &= near10 < 100
    lab, _ = ndimage.label(sea10)
    sea10 = np.isin(lab, np.unique(lab[-1, :])[1:])
    sd10 = ndimage.gaussian_filter(_signed_dist(~sea10, 10.0), 1.0)          # positive on land
    ci = (XX - DETAIL[0]) / 10.0 - 0.5
    cj = (DETAIL[3] - YY) / 10.0 - 0.5
    dw = ndimage.map_coordinates(sd10, [cj, ci], order=1, mode="nearest").astype(np.float32)
    sea = dw < 0

    # ---- the ground as the runtime will have it before the bluff step: the bicubic, then the beach profile
    Z = bicubic_grid(dtm, DETAIL, DETAIL_RES, xs, ys)
    beach = np.where(dw > 0, dw * BEACH_UP, dw * BEACH_DOWN)
    Z = Z + (beach - Z) * (1 - _smoothstep(BEACH_IN, BEACH_OUT, np.abs(dw)))

    # ---- bluffs: the mid-height line between toe and top, where the ground rises 4 m or more within ~200 m of the sea
    def midline(level: np.ndarray, reach: float) -> np.ndarray:
        phi = Z - level
        inside = ((phi >= 0) | (dw >= reach)) & ~sea
        lab, _ = ndimage.label(inside)
        keep = np.unique(lab[dw >= reach])
        inside = np.isin(lab, keep[keep > 0])
        lab, _ = ndimage.label(~inside)                 # no pockets of "outside" inland
        keep = np.unique(lab[sea])
        return _signed_dist(~np.isin(lab, keep[keep > 0]), COAST_AN, phi)

    def carry(band: np.ndarray, default: float) -> np.ndarray:
        """mean of Z over the band, smoothed along the coast, carried to every cell from its nearest band cell"""
        sig = 60 / COAST_AN
        num = ndimage.gaussian_filter(np.where(band, Z, 0), sig)
        den = ndimage.gaussian_filter(band.astype(np.float32), sig)
        v = np.where(den > 1e-3, num / np.maximum(den, 1e-3), default)
        if not band.any():
            return np.full(Z.shape, default, np.float32)
        idx = ndimage.distance_transform_edt(~band, return_distances=False, return_indices=True)
        return v[tuple(idx)].astype(np.float32)

    zb = np.where((dw > 40) & (dw < 200), Z, -1e9)
    hmax = ndimage.maximum_filter(zb, size=int(300 / COAST_AN) | 1)
    hmax = np.where(hmax < -1e8, 2.0, hmax)
    s0 = midline(2.0 + 0.5 * np.maximum(hmax - 2.0, 0), 220)
    top = np.maximum(carry((s0 >= 50) & (s0 <= 80) & (dw < 400), 2.0), 0.5)
    toe = np.clip(carry((s0 <= -50) & (s0 >= -80) & ~sea, 1.0), 0.8, None)
    toe = np.minimum(toe, top - 1.0)
    rise = top - toe
    s = midline(toe + 0.5 * rise, 220)
    # a bluff faces the sea: where the line turns inland (up a valley side) it fades out
    gsy, gsx = np.gradient(s, COAST_AN)
    gwy, gwx = np.gradient(dw, COAST_AN)
    align = (gsx * gwx + gsy * gwy) / (np.hypot(gsx, gsy) * np.hypot(gwx, gwy) + 1e-6)
    del gsx, gsy, gwx, gwy
    mid = np.abs(s) < COAST_AN
    if mid.any():
        idx = ndimage.distance_transform_edt(~mid, return_distances=False, return_indices=True)
        dw_mid = np.where(mid, dw, 0)[tuple(idx)]
        align_mid = np.where(mid, align, 0)[tuple(idx)]
    else:
        dw_mid = np.full(Z.shape, 1e9, np.float32)
        align_mid = np.zeros(Z.shape, np.float32)
    B = _smoothstep(3.5, 6.0, rise) * (1 - _smoothstep(140, 200, dw_mid)) * _smoothstep(0.45, 0.8, align_mid)
    # irregular line: a few metres in and out over 60-150 m
    s = s + 3.0 * _value_noise(XX, YY, 140.0, 7) + 1.5 * _value_noise(XX, YY, 55.0, 11)
    B = ndimage.gaussian_filter(B.astype(np.float32), 40 / COAST_AN)
    edge = np.minimum.reduce([XX - bounds[0], bounds[2] - XX, YY - bounds[1], bounds[3] - YY])
    B *= _smoothstep(COAST_EDGE, COAST_EDGE + 200, edge)
    top_eff = toe + B * rise

    o = k // 2
    sub = lambda a: a[o::k, o::k]
    coast = np.stack([np.clip(sub(dw), -150, 150), np.clip(sub(s), -150, 150), sub(top_eff), sub(toe)]).astype(np.float32)
    bl = sub(B) > 0.5
    info = {"res": COAST_RES, "shape": list(coast.shape[1:]), "bluff_km": round(float(bl.any(axis=0).sum()) * COAST_RES / 1000, 1),
            "bluff_rise_m": [round(float(np.percentile(sub(rise)[bl], p)), 1) for p in (10, 50, 90)] if bl.any() else []}
    print(f"  coast field {coast.shape[1:]} at {COAST_RES} m over {bounds}: bluffs along ~{info['bluff_km']} km, "
          f"rise p10/50/90 {info['bluff_rise_m']} m, in {time.time() - t0:.0f} s", file=sys.stderr)
    return {"coast": coast, "coast_bounds": np.array(bounds), "coast_info": json.dumps(info)}


# ------------------------------------------------------------------------------------------- sea bed
# hydro's shelf, 1:50 from 0.3 m at the shore, reached 12 m about 600 m out and stopped there: the rest of the sea was
# one flat floor, and with the water hidden the bed read as level ground (Kobina, 15 Oct 2026: "lower the ground").
# Now the shelf runs only to SEA_START, about 185 m out; there the ground drops away in a bank: within SEA_DROP_IN the
# slope steepens from 1:50 to SEA_DROP (varying along the coast), which eases over SEA_DROP_RUN to SEA_SLOPE. So the
# bed is about 20 m down 250 m out, 46 m at 400 m, 65 m at 600 m, 80 m at 1 km, 90 m at 2 km, 155 m at 10 km and some
# 350 m at the ring's far edge, with banks and hollows that grow with the depth. Out to SEA_START nothing changes: the
# beach, the coast field, the surf's edge. gpuocean reads the distance offshore from the depth past the coast field
# (wave_common.wgsl accraSea), and uses it only within some tens of metres of the shore; it draws its floor down to
# 45 m (vendor ocean.wgsl): deeper, its water is simply deep. The shallow water is narrower than it was (its waves
# steepen over the last 200 m instead of 550), and the plain sea's shore swell (depths under 7 m) with it.
SEA_START = 4.0                # the shelf's depth where the bank begins (about 185 m out)
SEA_DROP = 0.35                # the bank's slope (times 0.7 to 1.3 along the coast)
SEA_DROP_IN = 40.0             # over which (m) the 1:50 steepens into the bank
SEA_DROP_RUN = 250.0           # over which (m) the bank eases to SEA_SLOPE
SEA_SLOPE = 0.008              # the bed's slope far out (8 m a km)
# the roughness: (wavelength m, amplitude m) of each layer of noise; a layer is left out of a grid too coarse to hold it
# (four cells a wavelength), so the ring (62.5 m) has the long ones and the detail terrain (31.25 m) all of them
SEA_ROUGH = ((3000.0, 8.0), (1200.0, 4.5), (500.0, 2.2), (220.0, 1.0), (130.0, 0.5))
SEA_ROUGH_IN = (300.0, 1200.0)  # the roughness comes in between these distances offshore (m)
# the new bed is kept in these steps (m; the detail terrain, the ring): at 12 m down and more finer is not seen, and a
# sloping bed in terrain.bin's 2 cm steps is rounding noise its predictor cannot guess
SEA_STEP = (0.2, 1.0)


def _sea_of(z: np.ndarray) -> np.ndarray:
    """the sea in a heightmap as hydro left it: below zero and joined to the southern edge"""
    lab, _ = ndimage.label(z < 0)
    south = np.unique(lab[-1, :])
    return np.isin(lab, south[south > 0])


def _grid_xy(bounds, shape, res: float) -> tuple[np.ndarray, np.ndarray]:
    """world x, y of each cell's centre (rows north first)"""
    return (bounds[0] + (np.arange(shape[1]) + 0.5) * res)[None, :], (bounds[3] - (np.arange(shape[0]) + 0.5) * res)[:, None]


def _bed(d: np.ndarray, x: np.ndarray, y: np.ndarray, res: float) -> np.ndarray:
    """the bed's height (m, negative) at `d` metres offshore, rough with the layers `res` can hold"""
    x0 = (SEA_START - 0.3) / 0.02                          # where hydro's 1:50 from 0.3 m reaches SEA_START
    t = np.maximum(d - x0, 0.0)
    # the integral of a slope that starts at 1:50, rises to the bank's within SEA_DROP_IN and eases to SEA_SLOPE
    drop = SEA_DROP * (1.0 + 0.3 * _value_noise(x - 7000.0, y + 2000.0, 4000.0, 70))
    z = -SEA_START - (SEA_SLOPE * t + (drop - SEA_SLOPE) * SEA_DROP_RUN * (1.0 - np.exp(-t / SEA_DROP_RUN))
                      - (drop - 0.02) * SEA_DROP_IN * (1.0 - np.exp(-t / SEA_DROP_IN)))
    # the noise's own coordinates wander a little (ridges that bend, not lattice blobs)
    wx = x + 400.0 * _value_noise(x, y, 2600.0, 71)
    wy = y + 400.0 * _value_noise(x + 5000.0, y - 3000.0, 2600.0, 72)
    n = np.zeros(np.broadcast_shapes(d.shape, x.shape, y.shape), np.float64)
    for k, (lam, amp) in enumerate(SEA_ROUGH):
        if lam < 4.0 * res:
            continue
        a = 0.6 + 0.37 * k                                 # each layer turned, so no two lattices line up
        c, s = math.cos(a), math.sin(a)
        n += amp * _value_noise(c * wx - s * wy, s * wx + c * wy, lam, 80 + k)
    # more of it the deeper the bed (a third at the bank's top, all of it from 60 m down), none on the shelf
    depth = -z
    return z + n * _smoothstep(*SEA_ROUGH_IN, d) * np.clip(depth / 40.0, 0.3, 1.5)


def seabed(dtm: np.ndarray, ring: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The sea bed beyond the shelf, in both heightmaps (see SEA_START). Only cells at or below the shelf's edge
    change, each made afresh from that floor, so this can be run again on its own output, or on an older bed
    (python -m accra_pipeline.terrain seabed)."""
    dtm, ring = dtm.astype(np.float32).copy(), ring.astype(np.float32).copy()
    # distance offshore: on the ring, which holds the whole coast; on the detail grid its own (finer near the shore),
    # but never more than the ring's (land beyond the detail box's edges is only in the ring)
    sea_r, sea_d = _sea_of(ring), _sea_of(dtm)
    d_r = ndimage.distance_transform_edt(sea_r) * RING_RES
    d_d = ndimage.distance_transform_edt(sea_d) * DETAIL_RES
    xd, yd = _grid_xy(DETAIL, dtm.shape, DETAIL_RES)
    fi = (xd - RING[0]) / RING_RES - 0.5 + 0 * yd
    fj = (RING[3] - yd) / RING_RES - 0.5 + 0 * xd
    d_d = np.minimum(d_d, ndimage.map_coordinates(d_r, [fj, fi], order=1, mode="nearest"))
    deep = sea_d & (dtm <= -(SEA_START - 0.01))
    old = dtm.copy()
    dtm[deep] = np.minimum(-SEA_START, np.round(_bed(d_d, xd, yd, DETAIL_RES) / SEA_STEP[0]) * SEA_STEP[0])[deep]
    # the ring: inside the detail box it is the detail terrain's 2 x 2 means (moved by what the bed moved there),
    # outside it the same bed with the layers it can hold
    i0 = int(round((DETAIL[0] - RING[0]) / RING_RES)); j0 = int(round((RING[3] - DETAIL[3]) / RING_RES))
    dh, dw = dtm.shape[0] // 2, dtm.shape[1] // 2
    mean = lambda a: a[: dh * 2, : dw * 2].reshape(dh, 2, dw, 2).mean(axis=(1, 3))
    ring[j0:j0 + dh, i0:i0 + dw] += (mean(dtm) - mean(old)).astype(np.float32)
    inside = np.zeros(ring.shape, bool)
    inside[j0:j0 + dh, i0:i0 + dw] = True
    xr, yr = _grid_xy(RING, ring.shape, RING_RES)
    deep_r = sea_r & ~inside & (ring <= -(SEA_START - 0.01))
    ring[deep_r] = np.minimum(-SEA_START, np.round(_bed(d_r, xr, yr, RING_RES) / SEA_STEP[1]) * SEA_STEP[1])[deep_r]
    return dtm, ring


# ------------------------------------------------------------------------------------------- inland water's depth
# hydro lays the ground under every inland water body flat, 0.3 m under its shore's level (the water's surface: the
# game read the water's height off the ground there). Now its bed falls away from the bank at INLAND_SLOPE to the depth
# of its kind (Kobina, 16 Oct 2026, as the sea's: "it's also on a flat surface like the sea used to be"), with a little
# roughness; the game takes each body's surface from its level instead (src/render/water/water.worker.ts inland,
# src/render/water/inlandSurface.ts). Keep INLAND_DEPTH and INLAND_SLOPE in step with src/gen/place/water.ts.
INLAND_DEPTH = {"reservoir": 9.0, "lake": 4.0, "water": 2.5, "basin": 2.5, "river": 3.0, "canal": 2.0, "lagoon": 1.8,
                "pond": 1.8, "fishpond": 1.2, "oxbow": 1.5, "salt_pond": 0.4}
INLAND_SLOPE = 0.15


def inland_depth(dtm: np.ndarray, ring: np.ndarray, bodies: list, geo: dict) -> tuple[np.ndarray, np.ndarray]:
    """The beds of the inland water bodies (`bodies`: hydro's list, with their levels; `geo`: their polygons by OSM
    key). Made afresh from each body's level, so it can be run again on its own output (python -m
    accra_pipeline.terrain inland)."""
    dtm, ring = dtm.astype(np.float32).copy(), ring.astype(np.float32).copy()
    old = dtm.copy()
    tf = grid_transform(DETAIL, DETAIL_RES)
    xd, yd = _grid_xy(DETAIL, dtm.shape, DETAIL_RES)
    # which body has each cell: the last one over it, as hydro laid them (so overlapping outlines come out the same
    # however often this runs)
    owner = np.full(dtm.shape, -1, np.int32)
    for k, b in enumerate(bodies):
        g = geo.get(b["osm"])
        if g is not None and not g.is_empty:
            m = rasterize([(shapely.make_valid(g), 1)], out_shape=dtm.shape, transform=tf, fill=0, dtype="uint8", all_touched=False).astype(bool)
            owner[m] = k
    for k, b in enumerate(bodies):
        surf, full = b["level"] - 0.3, INLAND_DEPTH.get(b["kind"], 2.0)
        # (only ground at its surface or already its bed: a cell the sea or a later flattening took is left alone)
        m = (owner == k) & (old <= surf + 0.05) & (old >= surf - full - 0.35)
        if not m.any():
            continue
        d = (ndimage.distance_transform_edt(m) - 0.5) * DETAIL_RES
        depth = np.minimum(full, INLAND_SLOPE * d)
        rough = 0.25 * _value_noise(xd, yd, 90.0, 61) * (depth / full)
        dtm[m] = (surf - depth - rough)[m]
    i0 = int(round((DETAIL[0] - RING[0]) / RING_RES)); j0 = int(round((RING[3] - DETAIL[3]) / RING_RES))
    dh, dw = dtm.shape[0] // 2, dtm.shape[1] // 2
    mean = lambda a: a[: dh * 2, : dw * 2].reshape(dh, 2, dw, 2).mean(axis=(1, 3))
    ring[j0:j0 + dh, i0:i0 + dw] += (mean(dtm) - mean(old)).astype(np.float32)
    return dtm, ring


def add_inland() -> None:
    """Lay the inland water bodies' beds on the terrain already in terrain.npz (python -m accra_pipeline.terrain inland)."""
    terr = dict(np.load(STAGE / "terrain.npz"))
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    geo = {key: g for key, _t, g in osm["areas"]}
    bodies = json.loads(str(terr["water"]))
    before = terr["dtm"].copy()
    terr["dtm"], terr["ring"] = inland_depth(terr["dtm"], terr["ring"], bodies, geo)
    np.savez_compressed(STAGE / "terrain.npz", **terr)
    ch = np.abs(terr["dtm"] - before) > 0.01
    print(f"inland water: {len(bodies)} bodies, {int(ch.sum())} cells deepened, deepest {float((before - terr['dtm']).max()):.1f} m",
          file=sys.stderr)


def add_seabed() -> None:
    """Lay the sea bed on the terrain already in terrain.npz (python -m accra_pipeline.terrain seabed)."""
    terr = dict(np.load(STAGE / "terrain.npz"))
    before = float(terr["dtm"].min()), float(terr["ring"].min())
    terr["dtm"], terr["ring"] = seabed(terr["dtm"], terr["ring"])
    np.savez_compressed(STAGE / "terrain.npz", **terr)
    print(f"sea bed: deepest detail {before[0]:.1f} -> {terr['dtm'].min():.1f} m, ring {before[1]:.1f} -> {terr['ring'].min():.1f} m",
          file=sys.stderr)


def add_coast() -> None:
    """Recompute only the coast field on the terrain already in terrain.npz (python -m accra_pipeline.terrain coast)."""
    terr = dict(np.load(STAGE / "terrain.npz"))
    terr.update(coast_field(terr["dtm"]))
    np.savez_compressed(STAGE / "terrain.npz", **terr)


def ring_coverage() -> np.ndarray:
    """Open Buildings v3 footprint area per 62.5 m ring cell (from centroids + areas, no polygon parsing)."""
    import duckdb
    from .frame import ring_lonlat_bounds
    src = [str(CACHE / "openbuildings" / f) for f in OB_V3_FILES]       # the east's tile is kept to 5.50-5.85 N only
    w, s, e, n = ring_lonlat_bounds()
    con = duckdb.connect()
    con.execute("SET threads TO 8")
    rows = con.execute(f"""
        SELECT longitude, latitude, area_in_meters FROM read_csv({src!r}, header = true, compression = 'gzip',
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
    # built volume from the 2.5D rasters, each smoothed and resampled over its own rectangle, then laid on the box
    # (the first city's first: it wins where both reach)
    vol_dem = np.full(dsm.shape, np.nan, np.float32)
    k = int(round(DETAIL_RES / 2.0))
    for suffix in ("", "_east"):
        h25 = CACHE / "openbuildings" / "temporal" / f"heights_{HEIGHTS_YEAR}_2m{suffix}.tif"
        if not h25.exists():
            continue
        with rasterio.open(h25) as ds:
            h = ds.read(1)
            pr = ds.read(2)
            b = ds.bounds
        vol = np.where(pr >= 0.5, h, 0).astype(np.float32)   # 2 m cells
        del h, pr
        vol_s = ndimage.uniform_filter(vol, size=k)
        r0, c0 = int(round((DETAIL[3] - b.top) / DETAIL_RES)), int(round((b.left - DETAIL[0]) / DETAIL_RES))
        rh, cw = int(round((b.top - b.bottom) / DETAIL_RES)), int(round((b.right - b.left) / DETAIL_RES))
        part = ndimage.zoom(vol_s, (rh / vol.shape[0], cw / vol.shape[1]), order=1)[:rh, :cw]
        del vol, vol_s
        dst = vol_dem[r0:r0 + rh, c0:c0 + cw]
        free = np.isnan(dst)
        dst[free] = part[: dst.shape[0], : dst.shape[1]][free]
    # where no raster reaches (the box's north-west corner, ring country): the ring's footprint coverage, as the ring has
    cover_r = ring_coverage()
    miss = np.isnan(vol_dem)
    if miss.any():
        jj, ii = np.nonzero(miss)
        fi = (DETAIL[0] + (ii + 0.5) * DETAIL_RES - RING[0]) / RING_RES - 0.5
        fj = (RING[3] - (DETAIL[3] - (jj + 0.5) * DETAIL_RES)) / RING_RES - 0.5
        vol_dem[miss] = ndimage.map_coordinates(cover_r * RING_BUILT_H, [fj, fi], order=1, mode="nearest")

    # ---------------------------------------------------------------- bare earth
    tree_d = ndimage.binary_dilation(lc_dt == 1, iterations=1)
    tree_d &= ndimage.uniform_filter((lc_dt == 1).astype(np.float32), size=3) > 0.5
    dtm = bare_earth(dsm, vol_dem, tree_d, sea_dt, DETAIL_RES, windows=(3, 5, 9))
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
    stadiums = [(key, t.get("name"), shapely.make_valid(g)) for key, t, g in osm["areas"] if t.get("leisure") == "stadium"]
    fields = [shapely.make_valid(g) for key, t, g in osm["areas"] if t.get("leisure") in ("pitch", "track")]
    dtm, pads = flatten_stadiums(dtm, DETAIL, DETAIL_RES, stadiums, fields)
    print(f"  stadium pitches: {pads}", file=sys.stderr)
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
    dtm, ring = seabed(dtm, ring)
    dtm, ring = inland_depth(dtm, ring, bodies, {key: g for key, _n, _k, g in water_polys})

    np.savez_compressed(STAGE / "terrain.npz", dsm=dsm.astype(np.float32), dtm=dtm.astype(np.float32),
                        ring=ring.astype(np.float32), lc_detail=lc_d, lc_ring=lc_r, cover20=cover20, vol_dem=vol_dem,
                        cover_ring=cover_r, water=json.dumps(bodies), airfield=json.dumps(air),
                        ring_res=RING_RES, detail_res=DETAIL_RES, **coast_field(dtm))
    print(f"terrain: detail {dtm.shape} ({dtm.min():.1f}..{dtm.max():.1f} m), ring {ring.shape} at {RING_RES} m "
          f"({ring.min():.1f}..{ring.max():.1f} m), {len(bodies)} inland water bodies, airfield {air}, "
          f"in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    {"coast": add_coast, "seabed": add_seabed, "inland": add_inland}.get(sys.argv[1] if len(sys.argv) > 1 else "", run)()
