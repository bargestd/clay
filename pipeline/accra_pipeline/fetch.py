"""Stage 1: fetch every source into pipeline/cache and record it in sources.lock.json.

Usage: uv run python -m accra_pipeline.fetch [osm|openbuildings|heights25d|dem|worldcover|sentinel|all]
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import requests

from .frame import DETAIL, PROJ4, ring_lonlat_bounds

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "cache"
LOCK = ROOT / "sources.lock.json"

OSM_EXTRACT = "ghana-261006.osm.pbf"   # pinned Geofabrik snapshot (2026-10-06)
OSM_URL = f"https://download.geofabrik.de/africa/{OSM_EXTRACT}"
OB_V3_TILE = "0fd"                      # S2 level-4 cell covering Accra
OB_V3_URL = f"https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_4_gzip/{OB_V3_TILE}_buildings.csv.gz"
# East of the Greenwich meridian (Tema harbour, Kpone, Prampram, Dawhenya, Afienya) is S2 cell 103, a 2.03 GB tile
# reaching to Nigeria: it is streamed once and only the rows in OB_V3_EAST_BOX (lat, lat, lon, lon) are kept.
OB_V3_EAST_TILE = "103"
OB_V3_EAST_URL = f"https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_4_gzip/{OB_V3_EAST_TILE}_buildings.csv.gz"
OB_V3_EAST_BOX = (5.50, 5.85, -0.15, 0.15)
OB_V3_FILES = [f"{OB_V3_TILE}_buildings.csv.gz", f"{OB_V3_EAST_TILE}_buildings_accra.csv.gz"]
DEM_TILES = ["Copernicus_DSM_COG_10_N05_00_W001_00_DEM", "Copernicus_DSM_COG_10_N05_00_E000_00_DEM"]
WC_TILES = ["N03W003", "N03E000"]
HEIGHTS_YEAR = 2023


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def load_lock() -> dict:
    return json.loads(LOCK.read_text()) if LOCK.exists() else {}


def save_lock(lock: dict) -> None:
    LOCK.write_text(json.dumps(lock, indent=1, sort_keys=True) + "\n")


def file_hash(path: Path, algo: str = "md5") -> str:
    h = hashlib.new(algo)
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 22), b""):
            h.update(block)
    return h.hexdigest()


def download(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        head = requests.head(url, allow_redirects=True, timeout=60)
        size = int(head.headers.get("content-length", -1))
        if size == dest.stat().st_size:
            log(f"  cached {dest.name} ({size / 1e6:.1f} MB)")
            return dest
    log(f"  downloading {url}")
    # curl resumes interrupted transfers (-C -); the big Open Buildings tile is 1.46 GB
    subprocess.run(["curl", "-sSL", "--retry", "5", "-C", "-", "-o", str(dest), url], check=True)
    return dest


def record(lock: dict, key: str, **entry) -> None:
    entry["fetched"] = time.strftime("%Y-%m-%d")
    lock[key] = entry
    save_lock(lock)


def fetch_osm(lock: dict) -> None:
    p = download(OSM_URL, CACHE / "osm" / OSM_EXTRACT)
    md5 = file_hash(p)
    ref = requests.get(OSM_URL + ".md5", timeout=60).text.split()[0]
    if md5 != ref:
        raise RuntimeError(f"OSM extract checksum mismatch: {md5} != {ref}")
    record(lock, "osm", url=OSM_URL, path=str(p.relative_to(ROOT)), bytes=p.stat().st_size, md5=md5,
           licence="ODbL 1.0, (c) OpenStreetMap contributors")


def fetch_openbuildings(lock: dict) -> None:
    p = download(OB_V3_URL, CACHE / "openbuildings" / f"{OB_V3_TILE}_buildings.csv.gz")
    record(lock, "openbuildings_v3", url=OB_V3_URL, path=str(p.relative_to(ROOT)), bytes=p.stat().st_size,
           md5=file_hash(p), licence="CC BY 4.0, Google Open Buildings v3")


def fetch_openbuildings_east(lock: dict) -> None:
    dest = CACHE / "openbuildings" / OB_V3_FILES[1]
    s, n, w, e = OB_V3_EAST_BOX
    if not dest.exists():
        log(f"  streaming {OB_V3_EAST_URL}, keeping {s}-{n} N, {w}-{e} E")
        part, md5f, sizef = dest.with_suffix(".part"), dest.with_suffix(".md5"), dest.with_suffix(".bytes")
        subprocess.run(["bash", "-c", "set -o pipefail; curl -sS --retry 5 --retry-delay 5 \"$0\" | tee >(md5 > \"$1\") >(wc -c > \"$2\") "
                        "| gzip -dc | awk -F, 'NR==1 || ($1>=%s && $1<=%s && $2>=%s && $2<=%s)' | gzip -6 > \"$3\"" % (s, n, w, e),
                        OB_V3_EAST_URL, str(md5f), str(sizef), str(part)], check=True)
        part.rename(dest)
    md5f, sizef = dest.with_suffix(".md5"), dest.with_suffix(".bytes")
    record(lock, "openbuildings_v3_east", url=OB_V3_EAST_URL, path=str(dest.relative_to(ROOT)), bytes=dest.stat().st_size,
           md5=file_hash(dest), source_bytes=int(sizef.read_text().split()[0]) if sizef.exists() else None,
           source_md5=md5f.read_text().split()[0] if md5f.exists() else None, rows_kept={"lat": [s, n], "lon": [w, e]},
           licence="CC BY 4.0, Google Open Buildings v3")


def fetch_heights25d(lock: dict) -> None:
    """Range-read only the height + presence bands of the 2.5D Temporal tiles, warped to our grid at 2 m.

    The tiles are 0.5 m, 3-band, tiled DEFLATE with overviews; -ovr AUTO makes GDAL read the 2 m overview,
    so ~0.5 GB is transferred instead of 8 x 1.55 GB.
    """
    tdir = CACHE / "openbuildings" / "temporal"
    tiles = [l.strip() for l in (tdir / f"tiles_{HEIGHTS_YEAR}.txt").read_text().splitlines() if l.strip()]
    out = tdir / f"heights_{HEIGHTS_YEAR}_2m.tif"
    if not out.exists():
        # 1) pull the 2 m overview (6250^2) of bands 2+3 from every tile in parallel. Range reads are latency-bound,
        #    so big chunks + HTTP/2 + one process per tile matter far more than bandwidth.
        env = dict(os.environ, GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                   CPL_VSIL_CURL_CHUNK_SIZE="2097152", GDAL_HTTP_VERSION="2", GDAL_HTTP_MULTIPLEX="YES",
                   GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", VSI_CACHE="TRUE",
                   VSI_CACHE_SIZE="268435456", GDAL_CACHEMAX="1024", GDAL_HTTP_MAX_RETRY="8", GDAL_HTTP_RETRY_DELAY="3")
        t0 = time.time()
        parts, procs = [], []
        for u in tiles:
            part = tdir / ("ovr2m_" + u.rsplit("/", 1)[-1])
            parts.append(part)
            if part.exists():
                continue
            cmd = ["gdal_translate", "-q", "-b", "2", "-b", "3", "-outsize", "6250", "6250", "-r", "average",
                   "-co", "TILED=YES", "-co", "COMPRESS=DEFLATE", "-co", "PREDICTOR=3", f"/vsicurl/{u}",
                   str(part) + ".tmp.tif"]
            procs.append((subprocess.Popen(cmd, env=env), part))
        for p, part in procs:
            if p.wait() != 0:
                raise RuntimeError(f"gdal_translate failed for {part.name}")
            Path(str(part) + ".tmp.tif").rename(part)
        log(f"  extracted {len(parts)} tiles at 2 m in {time.time() - t0:.0f} s")
        # 2) local mosaic + reprojection onto the local grid
        tmp = out.with_suffix(".tmp.tif")
        cmd = ["gdalwarp", "-q", "-overwrite", "-t_srs", PROJ4, "-te", *map(str, DETAIL), "-tr", "2", "2",
               "-r", "average", "-multi", "-wo", "NUM_THREADS=ALL_CPUS", "-wo", "INIT_DEST=0", "-ot", "Float32",
               "-co", "TILED=YES", "-co", "COMPRESS=DEFLATE", "-co", "PREDICTOR=3", "-co", "BIGTIFF=YES",
               *map(str, parts), str(tmp)]
        subprocess.run(cmd, check=True)
        tmp.rename(out)
        log(f"  warped to the local grid in {time.time() - t0:.0f} s total")
    record(lock, "openbuildings_25d", year=HEIGHTS_YEAR, tiles=tiles, path=str(out.relative_to(ROOT)),
           bytes=out.stat().st_size, bands=["building_height", "building_presence"], resolution_m=2,
           licence="CC BY 4.0 (dual-licensed ODbL; CC BY chosen), Google Open Buildings 2.5D Temporal")


HEIGHTS_MANIFESTS = {32630: "0f_EPSG_32630", 32631: "11_EPSG_32631"}     # the east crosses into UTM 31 at the meridian


def east_height_tiles() -> list[tuple[int, str, tuple[float, float, float, float]]]:
    """The 2.5D tiles under the east (REGION[1]): (EPSG, URL, the part of the tile to read in its own metres)."""
    from pyproj import Transformer
    from .frame import REGION, to_lonlat
    E = REGION[1]
    ll = [to_lonlat(E[0] + (E[2] - E[0]) * i / 10, E[1] + (E[3] - E[1]) * j / 10) for i in range(11) for j in range(11)]
    out = []
    for epsg, stem in HEIGHTS_MANIFESTS.items():
        man = CACHE / "openbuildings" / "temporal" / f"{stem}_{HEIGHTS_YEAR}_06_30.json"
        if not man.exists():
            download(f"https://storage.googleapis.com/open-buildings-temporal-data/v1/manifests/{man.name}", man)
        t = Transformer.from_crs("EPSG:4326", f"EPSG:{epsg}", always_xy=True)
        u = [t.transform(lo, la) for lo, la in ll]
        x0, x1 = min(p[0] for p in u) - 300, max(p[0] for p in u) + 300
        y0, y1 = min(p[1] for p in u) - 300, max(p[1] for p in u) + 300
        mj = json.loads(man.read_text())
        prefix = mj["uriPrefix"].replace("gs://", "https://storage.googleapis.com/")
        for ts in mj["tilesets"]:
            for src in ts["sources"]:
                a, d = src["affineTransform"], src["dimensions"]
                tx0, ty1 = a["translateX"], a["translateY"]
                tx1, ty0 = tx0 + d["width"] * a["scaleX"], ty1 - d["height"] * abs(a.get("scaleY", a["scaleX"]))
                if tx0 < x1 and tx1 > x0 and ty1 > y0 and ty0 < y1:
                    win = (max(tx0, x0 // 2 * 2), min(ty1, y1 // 2 * 2 + 2), min(tx1, x1 // 2 * 2 + 2), max(ty0, y0 // 2 * 2))
                    out.append((epsg, prefix + src["uris"][0], win))
    return out


def fetch_heights25d_east(lock: dict) -> None:
    """The east's 2.5D heights: the 2 m overview of bands 2+3 of each tile under it, read only over the east, then
    warped onto the local grid over REGION[1] (heights.py reads this raster beside the first city's)."""
    from .frame import REGION
    tdir = CACHE / "openbuildings" / "temporal"
    out = tdir / f"heights_{HEIGHTS_YEAR}_2m_east.tif"
    tiles = east_height_tiles()
    if not out.exists():
        env = dict(os.environ, GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                   CPL_VSIL_CURL_CHUNK_SIZE="2097152", GDAL_HTTP_VERSION="2", GDAL_HTTP_MULTIPLEX="YES",
                   GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", VSI_CACHE="TRUE",
                   VSI_CACHE_SIZE="268435456", GDAL_CACHEMAX="1024", GDAL_HTTP_MAX_RETRY="8", GDAL_HTTP_RETRY_DELAY="3")
        t0 = time.time()
        parts, procs = [], []
        for epsg, u, (ulx, uly, lrx, lry) in tiles:
            part = tdir / ("ovr2m_east_" + u.rsplit("/", 1)[-1])
            parts.append(part)
            if part.exists():
                continue
            cmd = ["gdal_translate", "-q", "-b", "2", "-b", "3", "-projwin", str(ulx), str(uly), str(lrx), str(lry),
                   "-tr", "2", "2", "-r", "average", "-co", "TILED=YES", "-co", "COMPRESS=DEFLATE", "-co", "PREDICTOR=3",
                   f"/vsicurl/{u}", str(part) + ".tmp.tif"]
            procs.append((subprocess.Popen(cmd, env=env), part))
        for p, part in procs:
            if p.wait() != 0:
                raise RuntimeError(f"gdal_translate failed for {part.name}")
            Path(str(part) + ".tmp.tif").rename(part)
        log(f"  read {len(parts)} tiles at 2 m over the east in {time.time() - t0:.0f} s")
        # tiles of neighbouring S2 cells overlap with zeros outside their own cell: zero is no data here
        tmp = out.with_suffix(".tmp.tif")
        cmd = ["gdalwarp", "-q", "-overwrite", "-t_srs", PROJ4, "-te", *map(str, REGION[1]), "-tr", "2", "2",
               "-r", "average", "-srcnodata", "0", "-dstnodata", "0", "-multi", "-wo", "NUM_THREADS=ALL_CPUS", "-ot", "Float32",
               "-co", "TILED=YES", "-co", "COMPRESS=DEFLATE", "-co", "PREDICTOR=3", "-co", "BIGTIFF=YES",
               *map(str, parts), str(tmp)]
        subprocess.run(cmd, check=True)
        tmp.rename(out)
        log(f"  warped to the local grid in {time.time() - t0:.0f} s total")
    record(lock, "openbuildings_25d_east", year=HEIGHTS_YEAR, tiles=[u for _, u, _ in tiles], path=str(out.relative_to(ROOT)),
           bytes=out.stat().st_size, bands=["building_height", "building_presence"], resolution_m=2,
           licence="CC BY 4.0 (dual-licensed ODbL; CC BY chosen), Google Open Buildings 2.5D Temporal")


def fetch_dem(lock: dict) -> None:
    files = []
    for t in DEM_TILES:
        url = f"https://copernicus-dem-30m.s3.amazonaws.com/{t}/{t}.tif"
        p = download(url, CACHE / "dem" / f"{t}.tif")
        files.append({"url": url, "path": str(p.relative_to(ROOT)), "bytes": p.stat().st_size, "md5": file_hash(p)})
    record(lock, "copernicus_dem_glo30", files=files,
           licence="Copernicus DEM GLO-30: (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 "
                   "provided under COPERNICUS by the European Union and ESA; all rights reserved")


def fetch_worldcover(lock: dict) -> None:
    files = []
    for t in WC_TILES:
        url = f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif"
        p = download(url, CACHE / "worldcover" / f"ESA_WorldCover_10m_2021_v200_{t}_Map.tif")
        files.append({"url": url, "path": str(p.relative_to(ROOT)), "bytes": p.stat().st_size, "md5": file_hash(p)})
    record(lock, "esa_worldcover_2021_v200", files=files,
           licence="CC BY 4.0, (c) ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) "
                   "processed by ESA WorldCover consortium")


def fetch_sentinel(lock: dict) -> None:
    """Freeze the Sentinel-2 L2A scene list (dry season, low cloud). Pixels are read in M3."""
    from pystac_client import Client

    w, s, e, n = ring_lonlat_bounds()
    cat = Client.open("https://earth-search.aws.element84.com/v1")
    search = cat.search(collections=["sentinel-2-l2a"], bbox=[w, s, e, n],
                        datetime="2023-11-01/2026-03-31", query={"eo:cloud_cover": {"lt": 20}})
    items = []
    for it in search.items():
        m = it.datetime.month
        if m in (11, 12, 1, 2, 3):
            items.append({"id": it.id, "datetime": it.datetime.isoformat(), "cloud": it.properties.get("eo:cloud_cover"),
                          "mgrs": it.properties.get("grid:code")})
    items.sort(key=lambda d: d["id"])
    out = CACHE / "sentinel" / "scenes.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(items, indent=1))
    record(lock, "sentinel2_l2a_scenes", catalogue="https://earth-search.aws.element84.com/v1",
           collection="sentinel-2-l2a", scenes=len(items), path=str(out.relative_to(ROOT)),
           licence="Copernicus Sentinel data; credit: contains modified Copernicus Sentinel data")
    log(f"  {len(items)} dry-season scenes")


STEPS = {"osm": fetch_osm, "openbuildings": fetch_openbuildings, "openbuildings_east": fetch_openbuildings_east,
         "heights25d": fetch_heights25d, "heights25d_east": fetch_heights25d_east,
         "dem": fetch_dem, "worldcover": fetch_worldcover, "sentinel": fetch_sentinel}


def main(argv: list[str]) -> None:
    lock = load_lock()
    names = argv or ["all"]
    for name in (list(STEPS) if names == ["all"] else names):
        log(f"fetch {name}")
        STEPS[name](lock)


if __name__ == "__main__":
    main(sys.argv[1:])
