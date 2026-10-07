"""World frame shared by every pipeline stage (see docs/ARCHITECTURE.md §4).

Local metres: x = east, y = north, from a transverse Mercator centred on the city.
The runtime uses three.js axes X = x, Y = up, Z = -y.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

from pyproj import CRS, Transformer

LAT0 = 5.61
LON0 = -0.22
PROJ4 = f"+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m +no_defs"
LOCAL_CRS = CRS.from_proj4(PROJ4)

CHUNK = 500.0            # generation / LOD unit (m)
PACK = 2000.0            # download unit (m), 4 x 4 chunks
CHUNKS_PER_PACK = int(PACK // CHUNK)

# Full-detail domain: 5.52-5.70 N, 0.40-0.12 W (includes the Weija extension), snapped to packs.
DETAIL = (-20000.0, -10000.0, 12000.0, 10000.0)   # xmin, ymin, xmax, ymax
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
    return DETAIL[0] <= x < DETAIL[2] and DETAIL[1] <= y < DETAIL[3]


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
        "ring": RING,
        "chunkGrid": [CHUNK_GRID.nx, CHUNK_GRID.ny],
        "packGrid": [PACK_GRID.nx, PACK_GRID.ny],
        "quant": QUANT,
    }


if __name__ == "__main__":
    print(json.dumps(frame_json(), indent=1))
    print("detail lon/lat bounds:", detail_lonlat_bounds())
    print("ring lon/lat bounds:", ring_lonlat_bounds())
