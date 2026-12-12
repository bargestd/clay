"""Yard spots for the houses' water tanks -> public/data/v1/packs/y_i_j.bin (one per building pack tile)

Kobina, 11 Dec 2026: "only tanks not on roofs stand on a platform". A house whose roof cannot carry its tanks (a pitched
roof) keeps them in its yard: on a steel angle stand, a block stand, a braced tower, or on a low plinth on the ground.
Whether a house has yard tanks, and on what, is decided by the game from the house's seed and roof (src/gen/
buildingDetail.ts); this stage only finds where in the yard they can stand, which needs the compound's walls, its gate
and the neighbours' houses together, and is decided once for the city here.

It reads what ships (the building packs p_i_j.bin and the walls packs w_i_j.bin), so its records line up with the
packs' own building order whatever made them. For each house (types unknown, compound, bungalow, villa; 40 to 600 m2):

1. Candidates: along each edge of the footprint (simplified 0.3 m), at its ends, middle and past its corners, a
   rectangle standing GAP off the wall, square to it: a double stand (2.9 x 1.5 m, two tanks side by side) and a single
   one (1.55 m square).
2. A candidate is kept when its rectangle stays CLEAR_B from every house (its own too), CLEAR_W from every wall line,
   GATE_CLEAR from every gate, the way to it from the house's middle crosses no wall (the same compound), and seven of
   eight rays from it meet a wall or a house within ENCLOSED m (it is in a yard, not on a road or open land).
3. The best is the one farthest round the back: away from the house's street edge (the pack's front edge), else away
   from the nearest gate; a double is taken unless a single stands much further back.

Records: y_b (u16, the building's index in its pack), y_q (i16 x, y, 5 cm, from the building's chunk centre), y_head
(u8, the stand's long side, 256 steps a turn clockwise from north, as the game's headings), y_fit (u8: 1 single, 2
double). Houses with no spot have no record. `YARDS_PACKS=5_3,6_3` runs only those pack tiles (a check run).

    uv run --project pipeline python -m accra_pipeline.yards
"""
from __future__ import annotations

import gzip
import json
import math
import os
import struct
import sys
import time
from collections import Counter
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

from .frame import CHUNK, CHUNKS_PER_PACK, DETAIL, QUANT
from .pack import OUT, container, write

PACKS = OUT / "packs"
DT = {"u8": "<u1", "i8": "<i1", "u16": "<u2", "i16": "<i2", "u32": "<u4", "i32": "<i4", "f32": "<f4"}
#: house types that keep tanks in the yard (src/gen/typology.ts TYP: unknown, compound, bungalow, villa)
HOUSES = (0, 1, 2, 3)
AREA = (40.0, 600.0)
#: a stand's footprint (m): two tanks side by side, one tank
DOUBLE, SINGLE = (2.9, 1.5), (1.55, 1.55)
#: off the house's wall (m): room to walk round the stand
GAP = 0.8
#: clearances (m): from any house, from a wall line (the wall's half thickness and a hand), from a gate
CLEAR_B, CLEAR_W, GATE_CLEAR = 0.45, 0.25, 3.0
#: a ray from the spot must meet a wall or a house within this (m), in seven of eight directions
ENCLOSED = 40.0
#: around a pack tile (m): the neighbours' walls and houses read with it
MARGIN = 60.0


def read_container(path: Path) -> tuple[dict, dict]:
    raw = gzip.decompress(path.read_bytes())
    assert raw[:4] == b"ACR1", path
    hl = struct.unpack("<I", raw[4:8])[0]
    meta = json.loads(raw[8:8 + hl])
    base = 8 + hl + (-(8 + hl)) % 8
    return meta, {k: np.frombuffer(raw, DT[s["dtype"]], s["count"], base + s["offset"]) for k, s in meta["sections"].items()}


def _lines(lo, hi, lens) -> list[np.ndarray]:
    """int16 delta planes -> per item (n, 2) int arrays (first point absolute, then deltas)"""
    v = (lo.astype(np.uint16) | (hi.astype(np.uint16) << 8)).view(np.int16).astype(np.int64).reshape(-1, 2)
    ends = np.cumsum(np.asarray(lens, np.int64))
    return [np.cumsum(v[e - n:e], axis=0) for n, e in zip(lens, ends)]


def centre(ci: int, cj: int) -> tuple[float, float]:
    return DETAIL[0] + (ci + 0.5) * CHUNK, DETAIL[1] + (cj + 0.5) * CHUNK


def read_buildings(pi: int, pj: int) -> dict | None:
    """a pack tile's buildings: outer rings (world m), chunk, type, front edge"""
    f = PACKS / f"p_{pi}_{pj}.bin"
    if not f.exists():
        return None
    _, s = read_container(f)
    if "b_typ" not in s:
        return None
    ij = s["chunk_ij"].reshape(-1, 2)
    nb = len(s["b_rings"])
    chunk = np.repeat(np.arange(len(ij)), s["chunk_n"].astype(np.int64))
    rings = _lines(s["v_lo"], s["v_hi"], s["r_len"])
    outer, r = [], 0
    for b in range(nb):
        c = chunk[b]
        ox, oy = centre(pi * CHUNKS_PER_PACK + int(ij[c][0]), pj * CHUNKS_PER_PACK + int(ij[c][1]))
        outer.append(rings[r] * QUANT + (ox, oy))
        r += int(s["b_rings"][b])
    return {"outer": outer, "chunk": chunk, "ij": ij, "typ": s["b_typ"], "front": s["b_front"]}


def read_walls(pi: int, pj: int) -> tuple[list[np.ndarray], list[tuple[float, float]]]:
    f = PACKS / f"w_{pi}_{pj}.bin"
    if not f.exists():
        return [], []
    _, s = read_container(f)
    ij = s["chunk_ij"].reshape(-1, 2)
    lines = _lines(s["wl_lo"], s["wl_hi"], s["wl_len"])
    gq = s["gt_q"].reshape(-1, 2)
    out, gates, a, g = [], [], 0, 0
    for c in range(len(ij)):
        ox, oy = centre(pi * CHUNKS_PER_PACK + int(ij[c][0]), pj * CHUNKS_PER_PACK + int(ij[c][1]))
        for k in range(int(s["wl_n"][c])):
            out.append(lines[a + k] * QUANT + (ox, oy))
        for k in range(int(s["gt_n"][c])):
            gates.append((float(gq[g + k][0]) * QUANT + ox, float(gq[g + k][1]) * QUANT + oy))
        a += int(s["wl_n"][c]); g += int(s["gt_n"][c])
    return out, gates


def rect(cx: float, cy: float, t: np.ndarray, hx: float, hy: float) -> Polygon:
    n = np.array([-t[1], t[0]])
    c = np.array([cx, cy])
    return Polygon([c - t * hx - n * hy, c + t * hx - n * hy, c + t * hx + n * hy, c - t * hx + n * hy])


def candidates(ring: np.ndarray) -> list[tuple[float, float, np.ndarray, tuple[float, float]]]:
    """(x, y, long axis, size) along each edge of a counter-clockwise ring, GAP off it"""
    out = []
    m = len(ring)
    for k in range(m):
        a, b = ring[k], ring[(k + 1) % m]
        e = b - a
        L = float(np.hypot(*e))
        if L < 1.2:
            continue
        t = e / L
        n = np.array([t[1], -t[0]])                 # (outward on a counter-clockwise ring)
        for size in (DOUBLE, SINGLE):
            hx, hy = size[0] / 2, size[1] / 2
            off = n * (GAP + hy)
            for s in (hx, L / 2, L - hx, -hx - 0.3, L + hx + 0.3):
                if 0 <= s - hx and s + hx <= L or s < 0 or s > L:
                    p = a + t * s + off
                    out.append((float(p[0]), float(p[1]), t, size))
    return out


def do_pack(pt: tuple[int, int]) -> tuple[tuple[int, int], dict | None, Counter]:
    pi, pj = pt
    st = Counter()
    B = read_buildings(pi, pj)
    if B is None:
        return pt, None, st
    x0 = DETAIL[0] + pi * CHUNK * CHUNKS_PER_PACK - MARGIN
    y0 = DETAIL[1] + pj * CHUNK * CHUNKS_PER_PACK - MARGIN
    x1 = x0 + CHUNK * CHUNKS_PER_PACK + 2 * MARGIN
    y1 = y0 + CHUNK * CHUNKS_PER_PACK + 2 * MARGIN
    box = shapely.box(x0, y0, x1, y1)
    polys, walls, gates = [], [], []
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            nb = B if (di, dj) == (0, 0) else read_buildings(pi + di, pj + dj)
            if nb is not None:
                for r in nb["outer"]:
                    if len(r) >= 3 and r[:, 0].max() > x0 and r[:, 0].min() < x1 and r[:, 1].max() > y0 and r[:, 1].min() < y1:
                        polys.append(shapely.make_valid(Polygon(r)))
            wl, gt = read_walls(pi + di, pj + dj)
            walls += [LineString(w) for w in wl if len(w) >= 2 and box.intersects(LineString(w))]
            gates += [g for g in gt if x0 <= g[0] <= x1 and y0 <= g[1] <= y1]
    btree = shapely.STRtree(polys)
    wtree = shapely.STRtree(walls) if walls else None
    gpts = shapely.points(np.array(gates)) if gates else None
    gtree = shapely.STRtree(gpts) if gates else None
    wall_and_house = shapely.STRtree(list(polys) + walls)
    rays = [np.array([math.sin(a), math.cos(a)]) for a in np.arange(8) * math.pi / 4]

    rec_b, rec_q, rec_head, rec_fit = [], [], [], []
    for b, ring in enumerate(B["outer"]):
        if int(B["typ"][b]) not in HOUSES or len(ring) < 3 or b > 65535:
            continue
        P = shapely.make_valid(Polygon(ring))
        if not AREA[0] <= P.area <= AREA[1] or P.geom_type != "Polygon":
            continue
        st["houses"] += 1
        S = P.simplify(0.3)
        if S.geom_type != "Polygon" or len(S.exterior.coords) < 4:
            continue
        rr = np.asarray(S.exterior.coords)[:-1]
        if not bool(shapely.is_ccw(S.exterior)):
            rr = rr[::-1]
        mid = np.array([P.centroid.x, P.centroid.y])
        # which way is the back: away from the street edge, else from the nearest gate
        back = None
        fr = int(B["front"][b])
        if fr != 255 and fr < len(ring):
            # (from the street edge's middle through the house's: whichever way the ring runs)
            d = mid - (ring[fr] + ring[(fr + 1) % len(ring)]) / 2
            if np.hypot(*d) > 0.1:
                back = d / np.hypot(*d)
        if back is None and gtree is not None:
            gi = gtree.query_nearest(Point(*mid), max_distance=40.0)
            if len(gi):
                g = np.array(gates[int(gi[0])])
                d = mid - g
                if np.hypot(*d) > 0.1:
                    back = d / np.hypot(*d)
        cands = candidates(rr)
        if not cands:
            continue
        R = [rect(x, y, t, s[0] / 2, s[1] / 2) for x, y, t, s in cands]
        ok = np.ones(len(R), bool)
        hit = btree.query(shapely.buffer(R, CLEAR_B, join_style="mitre"), predicate="intersects")
        ok[hit[0]] = False
        if wtree is not None:
            hit = wtree.query(shapely.buffer(R, CLEAR_W, join_style="mitre"), predicate="intersects")
            ok[hit[0]] = False
        if gtree is not None:
            hit = gtree.query(shapely.buffer(R, GATE_CLEAR), predicate="intersects")
            ok[hit[0]] = False
        best = None
        for i in np.flatnonzero(ok):
            x, y, t, size = cands[i]
            c = np.array([x, y])
            # the same compound: no wall between the house's middle and the spot
            if wtree is not None and len(wtree.query(LineString([mid, c]), predicate="intersects")):
                st["across_wall"] += 1
                continue
            # in a yard: seven of eight rays meet a wall or a house
            rl = [LineString([c, c + d * ENCLOSED]) for d in rays]
            met = np.unique(wall_and_house.query(rl, predicate="intersects")[0])
            if len(met) < 7:
                st["open"] += 1
                continue
            d = c - mid
            score = float(np.dot(d / max(1e-6, np.hypot(*d)), back)) if back is not None else 0.0
            if size is SINGLE:
                score -= 0.3                                     # (a double unless a single stands much further back)
            if best is None or score > best[0]:
                best = (score, c, t, size)
        if best is None:
            st["no_spot"] += 1
            continue
        _, c, t, size = best
        ci = int(B["ij"][B["chunk"][b]][0]) + pi * CHUNKS_PER_PACK
        cj = int(B["ij"][B["chunk"][b]][1]) + pj * CHUNKS_PER_PACK
        ox, oy = centre(ci, cj)
        rec_b.append(b)
        rec_q += [round((c[0] - ox) / QUANT), round((c[1] - oy) / QUANT)]
        rec_head.append(int(round((math.atan2(t[0], t[1]) % (2 * math.pi)) / (2 * math.pi) * 256)) % 256)
        rec_fit.append(2 if size is DOUBLE else 1)
        st["double" if size is DOUBLE else "single"] += 1
    if not rec_b:
        return pt, None, st
    sec = {"y_b": np.array(rec_b, "<u2"), "y_q": np.array(rec_q, "<i2"), "y_head": np.array(rec_head, np.uint8),
           "y_fit": np.array(rec_fit, np.uint8)}
    return pt, sec, st


def run() -> None:
    t0 = time.time()
    only = os.environ.get("YARDS_PACKS")
    tiles = sorted((int(f.stem.split("_")[1]), int(f.stem.split("_")[2])) for f in PACKS.glob("p_*.bin"))
    if only:
        want = {tuple(int(v) for v in s.split("_")) for s in only.split(",")}
        tiles = [t for t in tiles if t in want]
    else:
        for old in PACKS.glob("y_*.bin"):
            old.unlink()
    workers = int(os.environ.get("YARDS_WORKERS") or max(1, min(9, (os.cpu_count() or 4) - 1)))
    total, nbytes, files = Counter(), 0, 0
    with get_context("fork").Pool(workers) as pool:
        for (pi, pj), sec, st in pool.imap_unordered(do_pack, tiles):
            total.update(st)
            if sec is not None:
                nbytes += write(PACKS / f"y_{pi}_{pj}.bin", container({"kind": "yards", "version": 1, "pack": [pi, pj],
                                                                       "quant": QUANT, "origin": "chunk centre"}, sec))
                files += 1
    print(f"yards: {files} files, {nbytes / 1e6:.2f} MB gz, {dict(total)} in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
