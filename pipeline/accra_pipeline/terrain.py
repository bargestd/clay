"""Stage 5: terrain + land cover rasters on the local grid -> cache/stage/terrain.npz

Detail heightmap: 1024 x 640 at 31.25 m (Copernicus GLO-30 is a surface model; v0 bare-earth correction below).
Ring heightmap:   640 x 640 at 125 m.
Land cover:       WorldCover classes at 20 m (detail) and 125 m (ring); building coverage at 20 m (detail).

M3 replaces the v0 bare-earth step with the full mask/inpaint/morphological filter, hydro- and runway-flattening.
"""
from __future__ import annotations

import pickle
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage

from .fetch import CACHE, DEM_TILES, HEIGHTS_YEAR, WC_TILES
from .frame import DETAIL, PROJ4, RING

STAGE = CACHE / "stage"
DETAIL_RES = 31.25
RING_RES = 125.0
LC_RES = 20.0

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


def sea_mask(lc: np.ndarray) -> np.ndarray:
    """Water connected to the southern edge (Gulf of Guinea)."""
    water = lc == 8
    lab, n = ndimage.label(water)
    south = np.unique(lab[-1, :])
    return np.isin(lab, south[south > 0])


def run() -> None:
    t0 = time.time()
    tmp = STAGE / "rasters"
    tmp.mkdir(parents=True, exist_ok=True)
    dems = [CACHE / "dem" / f"{t}.tif" for t in DEM_TILES]
    wcs = [CACHE / "worldcover" / f"ESA_WorldCover_10m_2021_v200_{t}_Map.tif" for t in WC_TILES]

    dsm = warp(dems, tmp / "dsm_detail.tif", DETAIL, DETAIL_RES, "cubic")
    ring = warp(dems, tmp / "dem_ring.tif", RING, RING_RES, "average")
    lc_d = warp(wcs, tmp / "lc_detail.tif", DETAIL, LC_RES, "mode", "Byte")
    lc_dt = warp(wcs, tmp / "lc_detail_dem.tif", DETAIL, DETAIL_RES, "mode", "Byte")
    lc_r = warp(wcs, tmp / "lc_ring.tif", RING, RING_RES, "mode", "Byte")
    lut = np.zeros(256, np.uint8)
    for code, cls in WC.items():
        lut[code] = cls
    lc_d, lc_dt, lc_r = lut[lc_d], lut[lc_dt], lut[lc_r]
    lc_d[sea_mask(lc_d)] = LC_SEA
    lc_r[sea_mask(lc_r)] = LC_SEA
    sea_dt = sea_mask(lc_dt)
    print(f"  warped DEM and land cover in {time.time() - t0:.0f} s", file=sys.stderr)

    # ---------------------------------------------------------------- building coverage + built volume
    with open(STAGE / "buildings.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    polys = [b["poly"] for b in B]
    ny, nx = int((DETAIL[3] - DETAIL[1]) / LC_RES), int((DETAIL[2] - DETAIL[0]) / LC_RES)
    sub = 8   # rasterise at 2.5 m, then block-average to 20 m
    fine = rasterize(((p, 1) for p in polys), out_shape=(ny * sub, nx * sub),
                     transform=grid_transform(DETAIL, LC_RES / sub), fill=0, dtype="uint8")
    cover20 = fine.reshape(ny, sub, nx, sub).mean(axis=(1, 3)).astype(np.float32)
    del fine

    # built volume per 31.25 m cell from the 2.5D raster (presence x height averaged), for the DSM correction
    h25 = CACHE / "openbuildings" / "temporal" / f"heights_{HEIGHTS_YEAR}_2m.tif"
    with rasterio.open(h25) as ds:
        h = ds.read(1)
        pr = ds.read(2)
    vol = np.where(pr >= 0.5, h, 0).astype(np.float32)   # 2 m cells
    del h, pr
    # 31.25 m is not a multiple of 2 m: average on 2 m, then zoom to the DEM grid
    k = int(round(DETAIL_RES / 2.0))
    vol_s = ndimage.uniform_filter(vol, size=k)
    zy, zx = dsm.shape[0] / vol.shape[0], dsm.shape[1] / vol.shape[1]
    vol_dem = ndimage.zoom(vol_s, (zy, zx), order=1)[: dsm.shape[0], : dsm.shape[1]]
    del vol, vol_s

    # ---------------------------------------------------------------- bare-earth v0
    dsm32 = dsm.astype(np.float32)
    # X-band radar sees roofs; a 30 m cell is roughly the area-weighted mean of roof and ground. Tall blocks are only
    # partly in the 30 m DSM, so never go below the local DSM minimum (+-78 m): bare earth can't be lower than that.
    floor = ndimage.grey_erosion(dsm32, size=(5, 5))
    dtm = np.clip(dsm32 - 0.85 * vol_dem, floor, dsm32)
    # trees: mask dense tree cover and inpaint from the surroundings
    tree = ndimage.binary_dilation(lc_dt == 1, iterations=1)
    tree &= ndimage.uniform_filter((lc_dt == 1).astype(np.float32), size=3) > 0.5
    valid = ~tree & ~sea_dt
    dtm = inpaint(dtm, valid)
    # remaining bumps (big roofs, tanks, stands): grey opening, then a gentle blur
    dtm = ndimage.grey_opening(dtm, size=(3, 3))
    dtm = ndimage.gaussian_filter(dtm, sigma=0.8)
    # the sea sits below the y=0 water plane; lagoon/reservoir levels are refined in M3
    dtm[sea_dt] = np.minimum(dtm[sea_dt], -2.0)
    ring_f = ring.astype(np.float32)
    ring_f[lc_r == LC_SEA] = np.minimum(ring_f[lc_r == LC_SEA], -2.0)

    np.savez_compressed(STAGE / "terrain.npz", dsm=dsm.astype(np.float32), dtm=dtm.astype(np.float32),
                        ring=ring_f, lc_detail=lc_d, lc_ring=lc_r, cover20=cover20, vol_dem=vol_dem)
    print(f"terrain: detail {dtm.shape} ({dtm.min():.1f}..{dtm.max():.1f} m), ring {ring_f.shape} "
          f"({ring_f.min():.1f}..{ring_f.max():.1f} m), DSM-DTM mean {np.mean(dsm - dtm):.2f} m, "
          f"in {time.time() - t0:.0f} s", file=sys.stderr)


def inpaint(z: np.ndarray, valid: np.ndarray, iters: int = 400) -> np.ndarray:
    """Fill invalid cells by iterated neighbourhood averaging (membrane interpolation)."""
    out = z.copy()
    if valid.all():
        return out
    # start from nearest valid value, then relax
    idx = ndimage.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    out = out[tuple(idx)]
    hole = ~valid
    for _ in range(iters):
        avg = ndimage.uniform_filter(out, size=3)
        out[hole] = avg[hole]
    return out


if __name__ == "__main__":
    run()
