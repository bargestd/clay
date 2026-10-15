"""Sentinel-2 L2A dry-season median composite on the local grid (10 m): blue, green, red, NIR, SWIR1.

Feeds the road-surface classifier (M4) and the macro ground colour (M3). Scenes come from the list frozen by
`fetch sentinel`; pixels are read as COG windows warped straight onto the detail grid (no full-tile downloads).
Clouds, cloud shadows and cirrus are masked with the scene classification layer (SCL).
"""
from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT

from .fetch import CACHE
from .frame import DETAIL, LOCAL_CRS, REGION, RING, to_lonlat

STAGE = CACHE / "stage"
RES = 10.0
BANDS = {"blue": "B02", "green": "B03", "red": "B04", "nir": "B08", "swir16": "B11"}
VALID_SCL = np.array([2, 4, 5, 6, 7], np.uint8)     # dark area, vegetation, bare soil, water, unclassified
PER_TILE = 12                                       # clearest scenes per MGRS tile
WARPED = CACHE / "sentinel" / "warped"


def pick_scenes() -> list[str]:
    scenes = json.loads((CACHE / "sentinel" / "scenes.json").read_text())
    by_tile: dict[str, list] = {}
    for s in scenes:
        code = (s.get("mgrs") or "").replace("MGRS-", "")
        if code in ("30NYM", "30NZM"):
            by_tile.setdefault(code, []).append(s)
    ids = []
    for code, lst in by_tile.items():
        lst.sort(key=lambda s: (s["cloud"] if s["cloud"] is not None else 100))
        ids += [s["id"] for s in lst[:PER_TILE]]
    return ids


def items_for(ids: list[str]):
    from pystac_client import Client
    cat = Client.open("https://earth-search.aws.element84.com/v1")
    return list(cat.search(collections=["sentinel-2-l2a"], ids=ids, max_items=len(ids)).items())


def warp(href: str, dst, resampling: str, bounds=DETAIL, res: float = RES) -> None:
    """One COG window warped onto a local grid by a separate gdalwarp process (parallel = fast range reads)."""
    import os
    import subprocess
    from .frame import PROJ4
    if dst.exists():
        return
    env = dict(os.environ, GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
               CPL_VSIL_CURL_CHUNK_SIZE="2097152", GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
               GDAL_HTTP_VERSION="2", GDAL_HTTP_MULTIPLEX="YES", GDAL_HTTP_MAX_RETRY="8", GDAL_HTTP_RETRY_DELAY="3",
               AWS_NO_SIGN_REQUEST="YES", VSI_CACHE="TRUE")
    tmp = dst.with_suffix(".tmp.tif")
    for attempt in range(4):        # S3 range reads occasionally drop; the whole window is retried
        r = subprocess.run(["gdalwarp", "-q", "-overwrite", "-t_srs", PROJ4, "-te", *map(str, bounds), "-tr", str(res), str(res),
                            "-r", resampling, "-srcnodata", "0", "-dstnodata", "0", "-co", "COMPRESS=DEFLATE", "-co", "TILED=YES",
                            "/vsicurl/" + href, str(tmp)], env=env, capture_output=True, text=True)
        if r.returncode == 0:
            tmp.rename(dst)
            return
        time.sleep(2 + 4 * attempt)
    raise RuntimeError(f"gdalwarp failed for {href}: {r.stderr.strip()[-400:]}")


def run() -> None:
    t0 = time.time()
    ids = pick_scenes()
    items = items_for(ids)
    print(f"  {len(items)} scenes", file=sys.stderr)
    # each rectangle of the city at 10 m (the first keeps its windows' old names, so its cache stays good), the ring at
    # 40 m, then the box: the ring's colour where no rectangle reaches (the north-west corner), the rectangles over it
    parts = []
    for k, rect in enumerate(REGION):
        over = [it for it in items if _overlaps(it.bbox, rect)]
        parts.append(STAGE / f"s2_part{k}.npz")
        composite(over, "" if k == 0 else f"_r{k}", rect, RES, parts[-1], t0)
    composite(items, "_ring", RING, RING_RES, STAGE / "s2_ring.npz", t0)
    mosaic(parts, STAGE / "s2_ring.npz", STAGE / "s2_composite.npz", t0)


def _overlaps(bbox, rect) -> bool:
    """A scene's lon/lat bbox against a local rectangle."""
    lon0, lat0 = to_lonlat(rect[0], rect[1])
    lon1, lat1 = to_lonlat(rect[2], rect[3])
    return bbox[0] < max(lon0, lon1) + 0.01 and bbox[2] > min(lon0, lon1) - 0.01 and bbox[1] < lat1 + 0.01 and bbox[3] > lat0 - 0.01


def mosaic(parts, ring_path, out_path, t0: float) -> None:
    from scipy import ndimage
    ring = dict(np.load(ring_path))
    rb, rr = ring["bounds"], float(ring["res"])
    w, h = int(round((DETAIL[2] - DETAIL[0]) / RES)), int(round((DETAIL[3] - DETAIL[1]) / RES))
    xs = DETAIL[0] + (np.arange(w) + 0.5) * RES
    ys = DETAIL[3] - (np.arange(h) + 0.5) * RES
    fi = (xs - rb[0]) / rr - 0.5
    fj = (rb[3] - ys) / rr - 0.5
    JJ, II = np.meshgrid(fj, fi, indexing="ij")
    out = {}
    for name in BANDS:
        out[name] = ndimage.map_coordinates(ring[name], [JJ, II], order=1, mode="nearest").astype(np.float32)
    del JJ, II
    for p in reversed(parts):           # the first city last: where the rectangles overlap it keeps its own colour
        d = dict(np.load(p))
        b = d["bounds"]
        c0, r0 = int(round((b[0] - DETAIL[0]) / RES)), int(round((DETAIL[3] - b[3]) / RES))
        for name in BANDS:
            a = d[name]
            dst = out[name][r0:r0 + a.shape[0], c0:c0 + a.shape[1]]
            ok = np.isfinite(a)
            dst[ok] = a[ok]
    np.savez_compressed(out_path, **out, res=RES, bounds=np.array(DETAIL))
    print(f"sentinel: mosaic {out['red'].shape} at {RES} m in {time.time() - t0:.0f} s -> {out_path}", file=sys.stderr)


RING_RES = 40.0


def composite(items, suffix: str, bounds, res: float, out_path, t0: float) -> None:

    def scale_offset(item, key):
        a = item.assets[key]
        rb = (a.extra_fields.get("raster:bands") or [{}])[0]
        # The STAC lists offset -0.1 (processing baseline 04.00+), but these COGs are already offset-free: blue DN
        # medians of 380-980 over the city would be negative reflectance with it. Checked per scene, Oct 2026.
        return float(rb.get("scale", 0.0001)), 0.0

    # 1) warp every (scene, band) window onto the local grid, 16 processes at a time
    WARPED.mkdir(parents=True, exist_ok=True)
    jobs = []
    for it in items:
        jobs.append((it.assets["scl"].href, WARPED / f"{it.id}{suffix}_scl.tif", "near", bounds, res))
        for name in BANDS:
            jobs.append((it.assets[name].href, WARPED / f"{it.id}{suffix}_{name}.tif", "average" if res > 20 else "bilinear", bounds, res))
    with ThreadPoolExecutor(16) as ex:
        list(ex.map(lambda j: warp(*j), jobs))
    print(f"  warped {len(jobs)} windows in {time.time() - t0:.0f} s", file=sys.stderr)

    # 2) masks from SCL, then a per-band median over the clear observations
    valid = []
    for it in items:
        with rasterio.open(WARPED / f"{it.id}{suffix}_scl.tif") as ds:
            valid.append(np.isin(ds.read(1), VALID_SCL))
    out = {}
    for name in BANDS:
        layers = []
        for i, it in enumerate(items):
            sc, of = scale_offset(it, name)
            with rasterio.open(WARPED / f"{it.id}{suffix}_{name}.tif") as ds:
                a = ds.read(1)
            v = np.where((a > 0) & valid[i], a.astype(np.float32) * sc + of, np.nan).astype(np.float32)
            layers.append(v)
        stack = np.stack(layers)
        out[name] = np.nanmedian(stack, axis=0).astype(np.float32)
        cnt = np.isfinite(stack).sum(axis=0)
        del stack, layers
        print(f"  {name}: median of {len(items)} scenes, pixels with no clear obs {int((cnt == 0).sum())}, "
              f"mean obs {cnt.mean():.1f} ({time.time() - t0:.0f} s)", file=sys.stderr)
    np.savez_compressed(out_path, **out, res=res, bounds=np.array(bounds))
    print(f"sentinel: composite {out['red'].shape} at {res} m in {time.time() - t0:.0f} s -> {out_path}", file=sys.stderr)


if __name__ == "__main__":
    run()
