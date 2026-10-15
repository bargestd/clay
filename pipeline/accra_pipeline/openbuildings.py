"""Stage 2b: filter the Open Buildings v3 tiles (0fd, and 103 east of the meridian) to the detail domain -> cache/stage/openbuildings.parquet."""
from __future__ import annotations

import sys
import time

import duckdb

from .fetch import CACHE, OB_V3_FILES
from .frame import detail_lonlat_bounds

STAGE = CACHE / "stage"


def run() -> None:
    srcs = [str(CACHE / "openbuildings" / f) for f in OB_V3_FILES]
    dst = STAGE / "openbuildings.parquet"
    STAGE.mkdir(parents=True, exist_ok=True)
    w, s, e, n = detail_lonlat_bounds(margin_m=150.0)
    t0 = time.time()
    con = duckdb.connect()
    con.execute("SET threads TO 8")
    con.execute(f"""
        COPY (
            SELECT latitude, longitude, area_in_meters, confidence, geometry, full_plus_code
            FROM read_csv({srcs!r}, header = true, compression = 'gzip',
                          columns = {{'latitude': 'DOUBLE', 'longitude': 'DOUBLE', 'area_in_meters': 'DOUBLE',
                                     'confidence': 'DOUBLE', 'geometry': 'VARCHAR', 'full_plus_code': 'VARCHAR'}})
            WHERE latitude BETWEEN {s} AND {n} AND longitude BETWEEN {w} AND {e}
        ) TO '{dst}' (FORMAT parquet, COMPRESSION zstd)
    """)
    cnt = con.execute(f"SELECT count(*), round(avg(confidence), 3) FROM '{dst}'").fetchone()
    print(f"openbuildings: {cnt[0]} polygons (mean confidence {cnt[1]}) in {time.time() - t0:.0f} s -> {dst}",
          file=sys.stderr)


if __name__ == "__main__":
    run()
