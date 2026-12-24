"""Where a house's yard can take plants -> public/data/v1/packs/g_i_j.bin (one per building pack tile)

Kobina, 14 Dec 2026: fill Accra's compounds with ornamental plants, fruit plants and backyard gardens. What grows in a
yard, and whether a house has a garden at all, is decided by the game from the house's own hash, the preset and the
editor's settings (wasm/accra-yard, src/gen/yardPlants.ts); this stage only finds WHERE in its yard each kind of
planting can stand, which needs the compound's walls and gates, the neighbours' houses, the city's own plants and the
yard's water tank together, and is decided once for the city here.

It reads what ships (the building packs p_i_j.bin, the walls packs w_i_j.bin, the vegetation packs v_i_j.bin and the
yard tanks y_i_j.bin), so its records follow the packs' own building order whatever made them.

1. A pack tile (with MARGIN round it) is rasterised at CELL m: every building, every wall line (thickened), every gate
   (a disc across its opening) blocked. The open cells are split into connected pieces; a piece bigger than YARD_MAX m2
   is open land or street, not a yard. Each yard cell belongs to the house nearest it (compound houses share a yard).
2. For each house (types unknown, compound, bungalow, villa; 25 to 1,500 m2), in its own yard cells:
   - tree spots: a trunk at least TRUNK_CLEAR from any house or wall, TREE_GAP from the city's own trees, out of the
     tank's corner and the way in from the gate; the best few round the back, each with its clearance (the crown's room);
   - wall beds: runs along the compound wall's inner face, BED_OFF off it, where the yard is open beside it;
   - house runs: runs along the house's own walls, POT_OFF off them, for pots, never on the front edge's middle (the door);
   - gate sides: just inside each gate of the compound, either side of it (the pots and the bougainvillea by the gate);
   - a garden: the largest rectangle square to the house that fits in the yard behind it, clear of the tank and trees.
3. Records (5 cm from the building's chunk centre, as y_q): per house g_b (u16 its index in the pack), g_n (u8 its
   spots); per spot g_k (u8: kind in the low 3 bits, 0 tree, 1 wall bed, 2 house run, 3 gate side, 4 garden; the
   heading's 32 steps a turn clockwise from north in the top 5), g_q (i16 x, y), g_a, g_s (u8: a tree's clearance in
   0.1 m and 0; a run's length in 0.25 m and its side (0 left of the heading, 1 right); a gate side's which side and
   0; a garden's half length and half width in 0.1 m).

    uv run --project pipeline python -m accra_pipeline.yardplants
    YARDPLANTS_PACKS=14_6 ...  (one tile, a check run)
"""
from __future__ import annotations

import math
import os
import sys
import time
from collections import Counter
from multiprocessing import get_context

import numpy as np
import shapely
from rasterio import features
from rasterio.transform import from_origin
from scipy import ndimage
from shapely.geometry import LineString, Polygon

from .frame import CHUNK, CHUNKS_PER_PACK, DETAIL, QUANT
from .pack import OUT, container, write
from .yards import PACKS, centre, read_buildings, read_container, read_walls

VEG = OUT / "veg"
#: house types with yards (src/gen/typology.ts TYP: unknown, compound, bungalow, villa) and their sizes (m2)
HOUSES = (0, 1, 2, 3)
AREA = (25.0, 1500.0)
#: raster cell (m) and the margin read round a pack tile (m)
CELL = 0.5
MARGIN = 40.0
#: an open piece larger than this (m2) is not a yard
YARD_MAX = 6000.0
#: a yard cell is a house's within this of it (m)
YARD_REACH = 30.0
#: a wall line's half thickness, a gate's reach (m)
WALL_HALF, GATE_PAD = 0.25, 0.6
#: a tree's trunk from any house or wall (m), from the city's own trees and shrubs (m), between two yard trees (m)
TRUNK_CLEAR, TREE_GAP, SHRUB_GAP, TREE_SPACING = 1.3, 3.5, 1.2, 4.5
#: the most tree spots a house keeps
TREES = 3
#: a wall bed's middle off the wall (m), a pot run's off the house (m); the shortest run (m)
BED_OFF, POT_OFF, RUN_MIN = 0.7, 0.35, 1.5
#: clear of the tank's stand (m), of the way in (m: either side of the line from a gate to the house)
TANK_CLEAR, WAY_HALF = 2.2, 1.4
#: a garden: its smallest sides (m), its largest half sides (m), and its edge off anything blocked (m)
GARDEN_MIN = (2.4, 1.8)
GARDEN_MAX = (9.0, 6.0)
GARDEN_PAD = 0.6

K_TREE, K_BED, K_RUN, K_GATE, K_GARDEN = 0, 1, 2, 3, 4


def heading(t: np.ndarray) -> int:
    """a direction (x east, y north) as 32 steps a turn clockwise from north"""
    return int(round((math.atan2(t[0], t[1]) % (2 * math.pi)) / (2 * math.pi) * 32)) % 32


def read_veg(pi: int, pj: int) -> tuple[np.ndarray, np.ndarray]:
    """the city's own plants in a pack tile: world x, y, and whether each is a tree (not a shrub)"""
    f = VEG / f"v_{pi}_{pj}.bin"
    if not f.exists():
        return np.zeros((0, 2)), np.zeros(0, bool)
    meta, s = read_container(f)
    x = (s["x_lo"].astype(np.int64) | ((s["x_hi"].astype(np.int64) & 15) << 8))
    y = (s["y_lo"].astype(np.int64) | ((s["y_hi"].astype(np.int64) & 15) << 8))
    sp = s["a"].astype(np.int64) >> 5
    out = np.zeros((len(x), 2))
    step = CHUNK / 4096
    for ci, cj, start, count in meta["chunks"]:
        ox, oy = centre(ci, cj)
        sl = slice(start, start + count)
        out[sl, 0] = (x[sl] + 0.5) * step - CHUNK / 2 + ox
        out[sl, 1] = (y[sl] + 0.5) * step - CHUNK / 2 + oy
    return out, sp != 5


def read_tanks(pi: int, pj: int, B: dict) -> dict[int, tuple[float, float]]:
    """the yard tanks' stands (yards.py) by building index: world x, y"""
    f = PACKS / f"y_{pi}_{pj}.bin"
    if not f.exists():
        return {}
    _, s = read_container(f)
    q = s["y_q"].reshape(-1, 2)
    out = {}
    for k, b in enumerate(s["y_b"]):
        c = B["chunk"][int(b)]
        ox, oy = centre(pi * CHUNKS_PER_PACK + int(B["ij"][c][0]), pj * CHUNKS_PER_PACK + int(B["ij"][c][1]))
        out[int(b)] = (float(q[k][0]) * QUANT + ox, float(q[k][1]) * QUANT + oy)
    return out


def runs(mask_line: np.ndarray, step: float) -> list[tuple[int, int]]:
    """the stretches of True in a 1-D mask, as (first, past the last) where at least RUN_MIN long"""
    out, i, n = [], 0, len(mask_line)
    while i < n:
        if mask_line[i]:
            j = i
            while j < n and mask_line[j]:
                j += 1
            if (j - i) * step >= RUN_MIN:
                out.append((i, j))
            i = j
        else:
            i += 1
    return out


def do_pack(pt: tuple[int, int]) -> tuple[tuple[int, int], dict | None, Counter]:
    pi, pj = pt
    st = Counter()
    B = read_buildings(pi, pj)
    if B is None:
        return pt, None, st
    x0 = DETAIL[0] + pi * CHUNK * CHUNKS_PER_PACK - MARGIN
    y0 = DETAIL[1] + pj * CHUNK * CHUNKS_PER_PACK - MARGIN
    side = CHUNK * CHUNKS_PER_PACK + 2 * MARGIN
    n = int(round(side / CELL))
    tr = from_origin(x0, y0 + side, CELL, CELL)          # (row 0 is the north edge)

    def rc(x, y):
        """world -> raster row, column (floats)"""
        return (y0 + side - np.asarray(y)) / CELL - 0.5, (np.asarray(x) - x0) / CELL - 0.5

    def xy(r, c):
        return x0 + (np.asarray(c) + 0.5) * CELL, y0 + side - (np.asarray(r) + 0.5) * CELL

    # every building (an id a house of this tile: its index + 1; others -1), walls, gates
    bshapes, walls, gates, vxy, vtree = [], [], [], [], []
    box = shapely.box(x0, y0, x0 + side, y0 + side)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            nb = B if (di, dj) == (0, 0) else read_buildings(pi + di, pj + dj)
            if nb is not None:
                for b, r in enumerate(nb["outer"]):
                    if len(r) >= 3 and r[:, 0].max() > x0 and r[:, 0].min() < x0 + side and r[:, 1].max() > y0 and r[:, 1].min() < y0 + side:
                        P = shapely.make_valid(Polygon(r))
                        if not P.is_empty:
                            bshapes.append((P, b + 1 if (di, dj) == (0, 0) else -1))
            wl, gt = read_walls(pi + di, pj + dj)
            walls += [LineString(w) for w in wl if len(w) >= 2 and box.intersects(LineString(w))]
            gates += [g for g in gt if x0 <= g[0] <= x0 + side and y0 <= g[1] <= y0 + side]
            p, t = read_veg(pi + di, pj + dj)
            if len(p):
                k = (p[:, 0] > x0) & (p[:, 0] < x0 + side) & (p[:, 1] > y0) & (p[:, 1] < y0 + side)
                vxy.append(p[k]); vtree.append(t[k])
    if not bshapes:
        return pt, None, st
    bid = features.rasterize([(P, v) for P, v in bshapes], out_shape=(n, n), transform=tr, fill=0, dtype="int32")
    house = bid != 0
    wall = np.zeros((n, n), bool)
    if walls:
        wall |= features.rasterize([(w.buffer(WALL_HALF, cap_style="flat"), 1) for w in walls], out_shape=(n, n), transform=tr,
                                   fill=0, dtype="uint8", all_touched=True).astype(bool)
    gate = np.zeros((n, n), bool)
    if gates:
        gate = features.rasterize([(shapely.Point(g).buffer(GATE_PAD + 1.6), 1) for g in gates], out_shape=(n, n), transform=tr,
                                  fill=0, dtype="uint8").astype(bool)
    blocked = house | wall | gate
    free = ~blocked
    # the open pieces; a big one is open land or street
    lab, nl = ndimage.label(free)
    area = np.bincount(lab.ravel(), minlength=nl + 1) * CELL * CELL
    yard = free & (area[lab] <= YARD_MAX) & (lab > 0)
    # each yard cell's nearest house (only this tile's houses own cells; others' cells are taken by none)
    owner_src = np.where(bid > 0, bid, 0)
    dist_b, ind = ndimage.distance_transform_edt(owner_src == 0, sampling=CELL, return_indices=True)
    owner = owner_src[ind[0], ind[1]]
    del ind
    # a neighbour's house nearer than this tile's: the cell is not ours (bid < 0 cells are other tiles' houses)
    other = np.where(bid < 0, 1, 0)
    dist_o = ndimage.distance_transform_edt(other == 0, sampling=CELL) if (bid < 0).any() else np.full((n, n), 1e9)
    owner[(dist_o < dist_b) | ~yard | (dist_b > YARD_REACH)] = 0
    # clearance from anything blocked (m)
    clear = ndimage.distance_transform_edt(free, sampling=CELL).astype(np.float32)
    # the city's own plants: trees push spots away by TREE_GAP, shrubs by SHRUB_GAP
    near_tree = np.zeros((n, n), bool)
    near_shrub = np.zeros((n, n), bool)
    if vxy:
        P = np.concatenate(vxy); T = np.concatenate(vtree)
        r, c = rc(P[:, 0], P[:, 1])
        r = np.clip(np.round(r).astype(int), 0, n - 1); c = np.clip(np.round(c).astype(int), 0, n - 1)
        m = np.zeros((n, n), bool); m[r[T], c[T]] = True
        if m.any():
            near_tree = ndimage.distance_transform_edt(~m, sampling=CELL) < TREE_GAP
        m = np.zeros((n, n), bool); m[r[~T], c[~T]] = True
        if m.any():
            near_shrub = ndimage.distance_transform_edt(~m, sampling=CELL) < SHRUB_GAP
    tanks = read_tanks(pi, pj, B)
    wtree = shapely.STRtree(walls) if walls else None
    # (the garden's sample grids by half sizes, made once)
    grids = {}
    gate_xy = np.array(gates) if gates else np.zeros((0, 2))

    # the houses' cells, gathered once: owner -> flat indices
    flat = owner.ravel()
    order = np.argsort(flat, kind="stable")
    cuts = np.searchsorted(flat[order], np.arange(len(B["outer"]) + 2))

    rec_b, rec_n, rec_k, rec_q, rec_a, rec_s = [], [], [], [], [], []
    for b, ring in enumerate(B["outer"]):
        if int(B["typ"][b]) not in HOUSES or len(ring) < 3 or b > 65535:
            continue
        P = shapely.make_valid(Polygon(ring))
        if P.geom_type != "Polygon" or not AREA[0] <= P.area <= AREA[1]:
            continue
        st["houses"] += 1
        cells = order[cuts[b + 1]:cuts[b + 2]]
        if not len(cells):
            st["no_yard"] += 1
            continue
        cr, cc = np.divmod(cells, n)
        cx, cy = xy(cr, cc)
        mid = np.array([P.centroid.x, P.centroid.y])
        ci = int(B["ij"][B["chunk"][b]][0]) + pi * CHUNKS_PER_PACK
        cj = int(B["ij"][B["chunk"][b]][1]) + pj * CHUNKS_PER_PACK
        ox, oy = centre(ci, cj)
        # which way is the back: away from the street edge, else away from the nearest gate
        back = None
        fr = int(B["front"][b])
        if fr != 255 and fr < len(ring):
            d = mid - (ring[fr] + ring[(fr + 1) % len(ring)]) / 2
            if np.hypot(*d) > 0.1:
                back = d / np.hypot(*d)
        # this house's gates: within its yard's reach
        g_own = []
        if len(gate_xy):
            dg = np.hypot(gate_xy[:, 0] - mid[0], gate_xy[:, 1] - mid[1])
            for gi in np.flatnonzero(dg < YARD_REACH + 5):
                g_own.append(gate_xy[gi])
        if back is None and g_own:
            d = mid - min(g_own, key=lambda g: np.hypot(*(g - mid)))
            if np.hypot(*d) > 0.1:
                back = d / np.hypot(*d)
        rel = np.stack([cx - mid[0], cy - mid[1]], 1)
        backness = rel @ back if back is not None else np.zeros(len(cells))
        # out of the tank's corner and the way in
        keep = np.ones(len(cells), bool)
        tk = tanks.get(b)
        if tk is not None:
            keep &= np.hypot(cx - tk[0], cy - tk[1]) > TANK_CLEAR
        for g in g_own:
            a, e = g, mid - g
            L = float(np.hypot(*e))
            if L < 0.5:
                continue
            t = e / L
            u = (cx - a[0]) * t[0] + (cy - a[1]) * t[1]
            v = np.abs(-(cx - a[0]) * t[1] + (cy - a[1]) * t[0])
            keep &= ~((u > -1) & (u < L) & (v < WAY_HALF))
        spots = []
        # trees: best round the back, clear of walls and houses, spaced
        cl = clear[cr, cc]
        ok = keep & (cl >= TRUNK_CLEAR) & ~near_tree[cr, cc]
        score = cl * 0.25 + backness * 0.15
        taken = []
        for i in np.argsort(-np.where(ok, score, -1e9))[:400]:
            if not ok[i] or len(taken) >= TREES:
                break
            p = np.array([cx[i], cy[i]])
            if any(np.hypot(*(p - q)) < TREE_SPACING for q in taken):
                continue
            taken.append(p)
            spots.append((K_TREE, p, 0, min(255, int(cl[i] * 10)), 0))
        st["trees"] += len(taken)
        # the garden: a rectangle square to the house's longest wall, behind it, in its own yard cells
        S = P.simplify(0.3)
        rr = np.asarray(S.exterior.coords)[:-1] if S.geom_type == "Polygon" else np.asarray(P.exterior.coords)[:-1]
        if not bool(shapely.is_ccw(Polygon(rr).exterior)):
            rr = rr[::-1]
        e = [(rr[(k + 1) % len(rr)] - rr[k]) for k in range(len(rr))]
        L = [float(np.hypot(*v)) for v in e]
        ax = e[int(np.argmax(L))] / max(L)
        own = np.zeros((n, n), bool)
        own[cr[keep], cc[keep]] = True
        gpad = own & (clear >= GARDEN_PAD)
        for q in taken:                                         # (not under the yard's trees' trunks)
            r0, c0 = rc(q[0], q[1])
            rr0, cc0 = int(round(float(r0))), int(round(float(c0)))
            gpad[max(0, rr0 - 4):rr0 + 5, max(0, cc0 - 4):cc0 + 5] = False
        best = None
        cand = np.flatnonzero(keep & (cl >= GARDEN_PAD + 0.9) & (backness > 0 if back is not None else True))
        if len(cand):
            for i in cand[np.argsort(-(cl[cand] + backness[cand] * 0.05))][:24]:
                c0 = np.array([cx[i], cy[i]])
                for hl in np.arange(GARDEN_MAX[0], GARDEN_MIN[0] / 2 - 1e-6, -0.6):
                    for hw in np.arange(min(GARDEN_MAX[1], hl), GARDEN_MIN[1] / 2 - 1e-6, -0.6):
                        if best is not None and hl * hw <= best[0]:
                            break
                        key = (round(hl, 2), round(hw, 2))
                        if key not in grids:
                            grids[key] = [g.ravel() for g in np.meshgrid(np.arange(-hl, hl + 1e-6, CELL), np.arange(-hw, hw + 1e-6, CELL))]
                        uu, vv = grids[key]
                        px = c0[0] + uu * ax[0] - vv * ax[1]
                        py = c0[1] + uu * ax[1] + vv * ax[0]
                        r1, c1 = rc(px, py)
                        r1 = np.round(r1).astype(int); c1 = np.round(c1).astype(int)
                        if r1.min() < 0 or c1.min() < 0 or r1.max() >= n or c1.max() >= n:
                            continue
                        if gpad[r1, c1].all():
                            best = (hl * hw, c0, hl, hw)
                            break
        if best is not None:
            _, c0, hl, hw = best
            spots.append((K_GARDEN, c0, heading(ax), min(255, int(hl * 10)), min(255, int(hw * 10))))
            st["gardens"] += 1
        # runs along the compound wall's inner face: the yard's cells BED_OFF off a wall, open beside it
        bed = own & (clear >= BED_OFF - 0.3) & (clear <= BED_OFF + 0.3) & ~near_shrub
        # (sampled along the house's yard edge: each wall line near this house walked at 0.5 m)
        for wi in (wtree.query(shapely.Point(*mid).buffer(YARD_REACH)) if wtree is not None else []):
            pts = np.asarray(walls[int(wi)].coords)
            for k in range(len(pts) - 1):
                a, e2 = pts[k], pts[k + 1] - pts[k]
                Lw = float(np.hypot(*e2))
                if Lw < RUN_MIN:
                    continue
                t = e2 / Lw
                nrm = np.array([-t[1], t[0]])
                us = np.arange(0.25, Lw, CELL)
                for sgn in (1, -1):
                    px = a[0] + us * t[0] + sgn * nrm[0] * (BED_OFF + WALL_HALF)
                    py = a[1] + us * t[1] + sgn * nrm[1] * (BED_OFF + WALL_HALF)
                    r1, c1 = rc(px, py)
                    r1 = np.round(r1).astype(int); c1 = np.round(c1).astype(int)
                    inb = (r1 >= 0) & (c1 >= 0) & (r1 < n) & (c1 < n)
                    m = np.zeros(len(us), bool)
                    m[inb] = bed[r1[inb], c1[inb]] | (own[r1[inb], c1[inb]] & (clear[r1[inb], c1[inb]] >= 0.4))
                    for s0, s1 in runs(m, CELL):
                        p = np.array([px[s0], py[s0]])
                        # (the wall stays on the run's left (0) or right (1) as one walks it)
                        spots.append((K_BED, p, heading(t), min(255, int((s1 - s0) * CELL / 0.25)), 0 if sgn < 0 else 1))
                        st["beds"] += 1
        # runs along the house's own walls (pots), off the front edge's middle where the door is; POT_OFF off the
        # house's true outline (the ring above is simplified by 0.3 m: where the true wall stands proud of an edge, the
        # run moves out by as much, or the pots stand in the wall)
        true_ring = np.asarray(P.exterior.coords)[:-1]
        for k in range(len(rr)):
            a, e2 = rr[k], rr[(k + 1) % len(rr)] - rr[k]
            Lw = float(np.hypot(*e2))
            if Lw < RUN_MIN:
                continue
            t = e2 / Lw
            nrm = np.array([t[1], -t[0]])                          # (outward on a counter-clockwise ring)
            rel = true_ring - a
            tu, tv = rel @ t, rel @ nrm
            near = (tu > -0.5) & (tu < Lw + 0.5) & (np.abs(tv) < 1.0)
            proud = max(0.0, float(tv[near].max())) if near.any() else 0.0
            us = np.arange(0.3, Lw - 0.3 + 1e-6, CELL)
            px = a[0] + us * t[0] + nrm[0] * (POT_OFF + proud)
            py = a[1] + us * t[1] + nrm[1] * (POT_OFF + proud)
            r1, c1 = rc(px, py)
            r1 = np.round(r1).astype(int); c1 = np.round(c1).astype(int)
            inb = (r1 >= 0) & (c1 >= 0) & (r1 < n) & (c1 < n)
            # (the pot's cell itself sits beside the house, so test the cell a step further out)
            r2, c2 = rc(px + nrm[0] * 0.5, py + nrm[1] * 0.5)
            r2 = np.round(r2).astype(int); c2 = np.round(c2).astype(int)
            inb &= (r2 >= 0) & (c2 >= 0) & (r2 < n) & (c2 < n)
            m = np.zeros(len(us), bool)
            m[inb] = owner[r2[inb], c2[inb]] == b + 1
            if tk is not None:
                m &= np.hypot(px - tk[0], py - tk[1]) > TANK_CLEAR
            # (is this the front edge? the ring was simplified, so match by direction and place)
            if back is not None and float(np.dot(nrm, back)) < -0.7:
                m &= (us < 0.9) | (us > Lw - 0.9)
            for s0, s1 in runs(m, CELL):
                p = np.array([px[s0], py[s0]])
                spots.append((K_RUN, p, heading(t), min(255, int((s1 - s0) * CELL / 0.25)), 1))
                st["runs"] += 1
        # just inside each gate, either side
        for g in g_own:
            gx, gy = g
            d = mid - g
            L2 = float(np.hypot(*d))
            if L2 < 1:
                continue
            t = d / L2
            nrm = np.array([-t[1], t[0]])
            for sgn in (1, -1):
                p = g + t * 1.0 + nrm * sgn * (GATE_PAD + 1.7)
                r1, c1 = rc(p[0], p[1])
                r1, c1 = int(round(float(r1))), int(round(float(c1)))
                if 0 <= r1 < n and 0 <= c1 < n and owner[r1, c1] == b + 1:
                    spots.append((K_GATE, p, heading(t), 0 if sgn > 0 else 1, 0))
                    st["gate_sides"] += 1
        # (at most 24 spots a house: runs first trimmed by length)
        if len(spots) > 24:
            fixed = [s for s in spots if s[0] in (K_TREE, K_GARDEN, K_GATE)]
            rest = sorted((s for s in spots if s[0] not in (K_TREE, K_GARDEN, K_GATE)), key=lambda s: -s[3])
            spots = fixed + rest[:24 - len(fixed)]
        if not spots:
            st["no_spot"] += 1
            continue
        rec_b.append(b)
        rec_n.append(len(spots))
        for kind, p, hd, sa, sb in spots:
            rec_k.append(kind | (hd << 3))
            rec_q += [round((p[0] - ox) / QUANT), round((p[1] - oy) / QUANT)]
            rec_a.append(sa)
            rec_s.append(sb)
    if not rec_b:
        return pt, None, st
    sec = {"g_b": np.array(rec_b, "<u2"), "g_n": np.array(rec_n, np.uint8), "g_k": np.array(rec_k, np.uint8),
           "g_q": np.array(rec_q, "<i2"), "g_a": np.array(rec_a, np.uint8), "g_s": np.array(rec_s, np.uint8)}
    return pt, sec, st


def run() -> None:
    t0 = time.time()
    only = os.environ.get("YARDPLANTS_PACKS")
    tiles = sorted((int(f.stem.split("_")[1]), int(f.stem.split("_")[2])) for f in PACKS.glob("p_*.bin"))
    out = OUT / os.environ.get("YARDPLANTS_OUT", "packs")
    if only:
        want = {tuple(int(v) for v in s.split("_")) for s in only.split(",")}
        tiles = [t for t in tiles if t in want]
    workers = int(os.environ.get("YARDPLANTS_WORKERS") or 3)
    total, nbytes, files = Counter(), 0, 0
    with get_context("fork").Pool(workers) as pool:
        for (pi, pj), sec, st in pool.imap_unordered(do_pack, tiles):
            total.update(st)
            if sec is not None:
                nbytes += write(out / f"g_{pi}_{pj}.bin", container({"kind": "yardplants", "version": 1, "pack": [pi, pj],
                                                                     "quant": QUANT, "origin": "chunk centre"}, sec))
                files += 1
    print(f"yardplants: {files} files, {nbytes / 1e6:.2f} MB gz, {dict(total)} in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
