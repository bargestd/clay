"""World frame shared by every pipeline stage (see docs/ARCHITECTURE.md §4).

Local metres: x = east, y = north, from a transverse Mercator centred on the city.
The runtime uses three.js axes X = x, Y = up, Z = -y.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from pyproj import CRS, Transformer

LAT0 = 5.61
LON0 = -0.22
PROJ4 = f"+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m +no_defs"
LOCAL_CRS = CRS.from_proj4(PROJ4)

CHUNK = 500.0            # generation / LOD unit (m)
PACK = 2000.0            # download unit (m), 4 x 4 chunks
CHUNKS_PER_PACK = int(PACK // CHUNK)

# The detailed city is two rectangles, snapped to packs:
#  - the first city, 5.52-5.70 N, 0.40-0.12 W (with the Weija extension);
#  - the east (15 Oct 2026): Nungua, Sakumono, Spintex, Tema, Ashaiman, Kpone, Prampram, Dawhenya and north to
#    Oyibi, Appolonia City and Afienya, 0.13 W-0.12 E, 5.52-5.83 N.
# DETAIL is their bounding box: every grid and raster (chunks, packs, terrain, ground) covers it, and chunk indices
# count from its south-west corner, which the east left where it was. Features (buildings, roads, walls, plants,
# people) are kept only inside REGION, so the box's north-west corner beyond Madina stays ring country.
REGION = ((-20000.0, -10000.0, 12000.0, 10000.0), (10000.0, -10000.0, 38000.0, 24000.0))
DETAIL = (-20000.0, -10000.0, 38000.0, 24000.0)   # xmin, ymin, xmax, ymax
# Horizon ring: +-40 km around the origin.
RING = (-40000.0, -40000.0, 40000.0, 40000.0)

QUANT = 0.05             # footprint quantisation (m): 5 cm (M0 A/B: 2 cm costs +1.2 MB city-wide for no visible gain)


@dataclass(frozen=True)
class Grid:
    xmin: float
    ymin: float
    xmax: float
    ymax: float
    cell: float

    @property
    def nx(self) -> int:
        return int(round((self.xmax - self.xmin) / self.cell))

    @property
    def ny(self) -> int:
        return int(round((self.ymax - self.ymin) / self.cell))


CHUNK_GRID = Grid(*DETAIL, CHUNK)
PACK_GRID = Grid(*DETAIL, PACK)

_fwd = Transformer.from_crs("EPSG:4326", LOCAL_CRS, always_xy=True)
_inv = Transformer.from_crs(LOCAL_CRS, "EPSG:4326", always_xy=True)


def to_local(lon, lat):
    """lon/lat (scalars or arrays) -> local x, y metres."""
    return _fwd.transform(lon, lat)


def to_lonlat(x, y):
    return _inv.transform(x, y)


def chunk_of(x: float, y: float) -> tuple[int, int]:
    return (int(math.floor((x - DETAIL[0]) / CHUNK)), int(math.floor((y - DETAIL[1]) / CHUNK)))


def in_detail(x: float, y: float) -> bool:
    """Inside the detailed city (REGION), not just its bounding box."""
    return any(r[0] <= x < r[2] and r[1] <= y < r[3] for r in REGION)


def in_region(x, y, margin: float = 0.0):
    """in_detail for arrays: a boolean mask, each rectangle grown by `margin` metres."""
    x = np.asarray(x, np.float64); y = np.asarray(y, np.float64)
    m = np.zeros(np.broadcast(x, y).shape, bool)
    for r in REGION:
        m |= (x >= r[0] - margin) & (x < r[2] + margin) & (y >= r[1] - margin) & (y < r[3] + margin)
    return m


def region_overlaps(x0: float, y0: float, x1: float, y1: float) -> bool:
    """Whether the rectangle (x0, y0)-(x1, y1) touches REGION."""
    return any(x1 >= r[0] and x0 <= r[2] and y1 >= r[1] and y0 <= r[3] for r in REGION)


def region_geom(margin: float = 0.0):
    """REGION as one shapely polygon, each rectangle grown by `margin` metres."""
    import shapely
    return shapely.union_all([shapely.box(r[0] - margin, r[1] - margin, r[2] + margin, r[3] + margin) for r in REGION])


def detail_lonlat_bounds(margin_m: float = 200.0) -> tuple[float, float, float, float]:
    """Conservative lon/lat bbox (w, s, e, n) of the detail domain."""
    xs, ys = [], []
    for i in range(11):
        t = i / 10
        for x, y in (
            (DETAIL[0] + t * (DETAIL[2] - DETAIL[0]), DETAIL[1] - margin_m),
            (DETAIL[0] + t * (DETAIL[2] - DETAIL[0]), DETAIL[3] + margin_m),
            (DETAIL[0] - margin_m, DETAIL[1] + t * (DETAIL[3] - DETAIL[1])),
            (DETAIL[2] + margin_m, DETAIL[1] + t * (DETAIL[3] - DETAIL[1])),
        ):
            lon, lat = to_lonlat(x, y)
            xs.append(lon)
            ys.append(lat)
    return min(xs), min(ys), max(xs), max(ys)


def ring_lonlat_bounds() -> tuple[float, float, float, float]:
    lons, lats = [], []
    for x in (RING[0], 0.0, RING[2]):
        for y in (RING[1], 0.0, RING[3]):
            lon, lat = to_lonlat(x, y)
            lons.append(lon)
            lats.append(lat)
    return min(lons) - 0.01, min(lats) - 0.01, max(lons) + 0.01, max(lats) + 0.01


def frame_json() -> dict:
    return {
        "proj4": PROJ4,
        "lat0": LAT0,
        "lon0": LON0,
        "axes": "local x = east, y = north (metres); three.js X = x, Y = up, Z = -y",
        "chunk": CHUNK,
        "pack": PACK,
        "detail": DETAIL,
        "region": REGION,
        "ring": RING,
        "chunkGrid": [CHUNK_GRID.nx, CHUNK_GRID.ny],
        "packGrid": [PACK_GRID.nx, PACK_GRID.ny],
        "quant": QUANT,
    }


if __name__ == "__main__":
    print(json.dumps(frame_json(), indent=1))
    print("detail lon/lat bounds:", detail_lonlat_bounds())
    print("ring lon/lat bounds:", ring_lonlat_bounds())
