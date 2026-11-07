"""The room beside each road: how far each side of each section of the lane graph is clear of roofs and compound walls
-> public/data/v1/walkroom.bin (gzip). Run after `traffic` (it reads traffic.bin as written, so the numbering and the
places are the runtime's): uv run python -m accra_pipeline.walkroom

Why (Kobina, 7 Nov 2026: "they walk through buildings, which shouldn't even happen"): a road without a sidewalk has its
walkers 0.45 to 0.95 m past the carriageway's edge (wasm/accra-sim ped.rs walk_off), they step out to 1.4 m past it for a
vehicle and the crowd pushes them further, while the plots stage stands a compound wall 0.5 m past the road's edge and
a house may stand right at it. The street simulation knows nothing beyond the road, so it is told here, once for the
city: for each side of each section the least distance, along its middle (the corners left out, where the next road's
houses are), from the carriageway's edge to the nearest roof, wall or gate. Walkers keep inside it (their line, their
step aside, the crowd), and a vehicle going round something fallen in the road keeps its body inside it when it goes
onto the verge or the pavement.

Layout (little-endian), after gunzip:
  'AWRM' u32 version (1), u32 edges, u32 check (traffic.bin's edges: the sum over them of a * 31 + b * 17 + points * 7 +
  half width in decimetres, wrapping), then per edge two bytes: the room left of its first-to-last direction, then
  right, in UNIT metres from the carriageway's edge (0: a roof or wall at the edge or over it; 255: none within REACH).

Cost at run time: two bytes an edge held by the simulation (about 0.5 MB for the city), read where a walker's line
or a vehicle's move across the road is worked out; nothing a frame.
"""
from __future__ import annotations

import gzip
import pickle
import struct
import sys
import time

import numpy as np
import shapely
import shapely.ops

from . import clearance
from .roads import STAGE
from .traffic import OUT as TRAFFIC_OUT

VERSION = 1
OUT = TRAFFIC_OUT.parent / "walkroom.bin"
#: how far past the carriageway's edge it looks (m), and the step of the stored room (m)
REACH = 8.0
UNIT = 0.05
#: each end of a section left out of the measure (m): the corner's houses belong to the road round it
END = 3.0


def read_graph(path):
    """traffic.bin's edges: (a, b, points, half width in decimetres) per edge and each one's points (metres)"""
    d = gzip.decompress(path.read_bytes())
    assert d[:4] == b"ATRF", "not a lane graph"
    version = struct.unpack_from("<I", d, 4)[0]
    nc = 8 if version == 1 else 11
    counts = struct.unpack_from(f"<{nc}I", d, 8)
    nn, ne = counts[0], counts[1]
    o = 8 + 4 * nc + 8 + nn * 8
    rec = np.frombuffer(d, np.dtype([("a", "<u4"), ("b", "<u4"), ("p0", "<u4"), ("pn", "<u2"), ("cls", "u1"), ("flags", "u1"),
                                     ("lf", "u1"), ("lb", "u1"), ("hw", "u1"), ("sh", "u1"), ("swl", "u1"), ("swr", "u1"),
                                     ("rest", "V10")]), ne, o)
    o += ne * 32
    first = np.frombuffer(d, "<i4", ne * 2, o).reshape(ne, 2).astype(np.int64)
    o += ne * 8
    pn = rec["pn"].astype(np.int64)
    delta = np.frombuffer(d, "<i2", int((pn - 1).sum()) * 2, o).reshape(-1, 2).astype(np.int64)
    # each edge's points: its first, then its deltas summed
    starts = np.r_[0, np.cumsum(pn - 1)[:-1]]
    xy = np.empty((int(pn.sum()), 2), np.int64)
    at = np.r_[0, np.cumsum(pn)[:-1]]
    xy[at] = first
    rest = np.ones(len(xy), bool)
    rest[at] = False
    xy[rest] = delta
    # (a running sum within each edge: the whole array's, less the sum before each edge's first point)
    cum = np.cumsum(xy, axis=0)
    base = np.repeat(cum[at] - xy[at], pn, axis=0)
    xy = (cum - base) * 0.1
    del starts
    return rec, pn, xy


def check_of(rec) -> int:
    v = (rec["a"].astype(np.uint64) * 31 + rec["b"].astype(np.uint64) * 17 + rec["pn"].astype(np.uint64) * 7 + rec["hw"].astype(np.uint64))
    return int(v.sum() & np.uint64(0xFFFF_FFFF))


def run() -> None:
    t0 = time.time()
    rec, pn, xy = read_graph(TRAFFIC_OUT)
    ne = len(rec)
    hw = rec["hw"].astype(np.float64) * 0.1
    lines = shapely.linestrings(xy, indices=np.repeat(np.arange(ne), pn))
    length = shapely.length(lines)
    # the middle of each section (END off each end, or its middle third when it is short)
    cut = np.minimum(END, length / 3.0)
    mid = np.array([shapely.ops.substring(ln, c, L - c) if L > 0.2 else ln for ln, c, L in zip(lines, cut, length)], dtype=object)
    print(f"  walkroom: {ne} edges read ({time.time() - t0:.0f} s)", file=sys.stderr)

    # what stands beside the roads: the houses as drawn (clearance applied), the compound walls and their gates
    with open(STAGE / "buildings.pkl", "rb") as f:
        B = clearance.apply(pickle.load(f)["buildings"])
    roofs = [b["poly"] for b in B]
    del B
    with open(STAGE / "walls.pkl", "rb") as f:
        W = pickle.load(f)
    walls = [shapely.LineString(np.asarray(w["xy"], np.float64)[:, :2]) for w in W["walls"] if len(w["xy"]) >= 2]
    gates = []
    for g in W["gates"]:
        if g["src"] != 0:
            continue
        dx, dy = np.cos(g["head"]) * g["w"] / 2, np.sin(g["head"]) * g["w"] / 2
        gates.append(shapely.LineString([(g["x"] - dx, g["y"] - dy), (g["x"] + dx, g["y"] + dy)]))
    del W
    bars = np.array(roofs + walls + gates, dtype=object)
    tree = shapely.STRtree(bars)
    print(f"  walkroom: {len(roofs)} roofs, {len(walls)} walls, {len(gates)} gates ({time.time() - t0:.0f} s)", file=sys.stderr)

    out = np.zeros((ne, 2), np.uint8)
    for k, sgn in ((0, 1.0), (1, -1.0)):
        # the side's band: from the centre line out to REACH past the edge (a positive single-sided buffer is the left)
        band = shapely.buffer(mid, sgn * (hw + REACH), single_sided=True, cap_style="flat")
        pe, pb = tree.query(band, predicate="intersects")
        d = shapely.distance(mid[pe], bars[pb]) - hw[pe]
        room = np.full(ne, REACH)
        np.minimum.at(room, pe, np.maximum(d, 0.0))
        out[:, k] = np.where(room >= REACH, 255, np.minimum(254, np.floor(room / UNIT))).astype(np.uint8)
        print(f"  walkroom: side {'left' if k == 0 else 'right'}: {len(pe)} near pairs, under 0.5 m on {int((room < 0.5).sum())} sides, "
              f"under 1 m on {int((room < 1.0).sum())}, open on {int((room >= REACH).sum())} ({time.time() - t0:.0f} s)", file=sys.stderr)
    body = b"AWRM" + struct.pack("<III", VERSION, ne, check_of(rec)) + out.tobytes()
    OUT.write_bytes(gzip.compress(body, 9, mtime=0))
    print(f"walkroom: {ne} edges -> {OUT.name} {len(body) / 1e6:.2f} MB, {OUT.stat().st_size / 1e6:.3f} MB gzip in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
