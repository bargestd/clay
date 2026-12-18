"""Stage: grasspatches (after ground and roads, and after an editor bake of the roads) -> public/data/v1/ground/grass_patches.bin

The city's grass as patches the editor picks one at a time (Kobina, 9 Nov 2026: "making grass patches (areas)
selectable and customisable individually / independently"; then "a lot of these disjoint patches should be merged, cos
there's no space between them"). A patch is a stretch of grass that touches itself: the 10 m ground classes' grass
(grass and the sparse class together), forest floor (leaf litter) and wetland (mud) each on their own, cut only by the
roads: the roads stage's ways as the editor has them (ways-edit.json: the paths are not in it), each its own width, a
cell wherever it touches one, but the tracks and the narrow unpaved roads (a forest's dirt roads, a farm's tracks and
footpaths leave no space between the grass either side of them: Achimota Forest is crossed by some thirty). Bits a cell apart count as touching (the 10 m
classes are noisy there); nothing is split for being large. A bit under 12 cells joins the nearest patch of its kind
within 40 m (the cells under a road and the scraps between houses); further off it is a patch of its own. Every cell of
those classes belongs to exactly one patch.

Editor only: the game never reads it (a patch's own settings are saved with its cells in world.json `grassPatches`, so
renumbering here never loses an edit). Gzipped, little-endian:
  u32 x 8   magic 'GRP1', w, h (cells of the ground classes' grid), n patches, n runs, x0, y1 (i32 m: its west and north
            edges), the cell (m)
  u8[n]     each patch's kind (1 grass, 2 forest floor, 3 wetland), padded to 4 bytes
  u16[n*4]  its box in cells (i0, j0, i1, j1, inclusive; rows north to south)
  u32[n]    its cells
  u32[n+1]  where its runs begin
  u16[r*3]  the runs, a patch's together by row: row, first cell, past the last cell
"""
from __future__ import annotations

import gzip
import json
import struct
import sys
import time

import numpy as np
import shapely
from rasterio.features import rasterize
from scipy import ndimage

from .fetch import CACHE, ROOT as PIPE_ROOT
from .terrain import grid_transform

STAGE = CACHE / "stage"
OUT = PIPE_ROOT.parent / "public" / "data" / "v1" / "ground" / "grass_patches.bin"
# the kinds of patch, and the ground classes each is made of (ground.py: 2 grass, 4 sparse, 3 leaves, 6 mud)
KINDS = [(1, (2, 4)), (2, (3,)), (3, (6,))]
# the roads that do not cut a patch: tracks (roads.py CLS; the paths are not in the editor's index at all), and an
# unpaved road (roads.py M_LATERITE, M_GRAVEL) narrower than DIRT_CUTS m
NOT_CUTTING = {14}
UNPAVED_MATS = {6, 7}
DIRT_CUTS = 5.0
WAYS = PIPE_ROOT.parent / "public" / "data" / "v1" / "ways-edit.json"
# a bit under this many cells joins the nearest patch of its kind within NEAR cells
TINY = 12
NEAR = 4
EIGHT = np.ones((3, 3), bool)


def runs_of(labels: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """every run of one label along a row: (label, row, first, past the last), ordered by label, row, first"""
    prev = np.zeros_like(labels)
    prev[:, 1:] = labels[:, :-1]
    nxt = np.zeros_like(labels)
    nxt[:, :-1] = labels[:, 1:]
    js, i0 = np.nonzero((labels != prev) & (labels > 0))
    je, i1 = np.nonzero((labels != nxt) & (labels > 0))
    assert len(js) == len(je) and (js == je).all()
    lab = labels[js, i0]
    order = np.lexsort((i0, js, lab))
    return lab[order], js[order], i0[order], i1[order] + 1


def run() -> None:
    t0 = time.time()
    d = np.load(STAGE / "ground.npz")
    cls = d["ground"] & 15
    bounds = d["bounds"]
    res = float(d["res"])
    h, w = cls.shape
    edit = json.loads(WAYS.read_text())
    q = edit["q"]
    polys = []
    for way in edit["ways"]:
        wcls, wdm, mat, flat = way[1], way[2], way[8], way[9]
        if wcls in NOT_CUTTING or (mat in UNPAVED_MATS and wdm / 10 < DIRT_CUTS) or len(flat) < 4:
            continue
        pts = np.cumsum(np.asarray(flat, np.float64).reshape(-1, 2), axis=0) * q
        polys.append(shapely.LineString(pts).buffer(max(wdm * 0.05, 1.5), cap_style="flat"))
    road = rasterize(((g, 1) for g in polys), out_shape=(h, w), transform=grid_transform(bounds, res), fill=0, dtype="uint8",
                     all_touched=True).astype(bool)
    del edit, polys
    labels = np.zeros((h, w), np.int32)
    kind_of: list[int] = []
    for kind, classes in KINDS:
        m = np.isin(cls, classes)
        # bits a cell apart joined; never across a road
        lab, k = ndimage.label(ndimage.binary_closing(m, EIGHT) & ~road, EIGHT)
        lab[~m] = 0
        # small bits and the cells under the roads: the nearest patch that is not small, within NEAR cells
        size = np.bincount(lab.ravel(), minlength=k + 1)
        good = (size >= TINY)[lab] & (lab > 0)
        dist, idx = ndimage.distance_transform_edt(~good, return_indices=True)
        fix = m & ~good & (dist <= NEAR)
        lab[fix] = lab[idx[0][fix], idx[1][fix]]
        # what is left out (far from any patch, under a road on its own): its own patches, as it touches itself
        rest, rk = ndimage.label(m & (lab == 0), EIGHT)
        lab[rest > 0] = rest[rest > 0] + k
        u, inv = np.unique(lab, return_inverse=True)
        inv = inv.reshape(lab.shape).astype(np.int32)
        if u[0] != 0:
            inv += 1
        n = len(u) - (1 if u[0] == 0 else 0)
        labels[m] = inv[m] + len(kind_of)
        kind_of += [kind] * n
        print(f"  {['', 'grass', 'forest floor', 'wetland'][kind]}: {n} patches ({time.time() - t0:.0f} s)", file=sys.stderr)
    write_index(labels, kind_of, bounds, res, t0)


def write_index(labels: np.ndarray, kind_of: list[int], bounds, res: float, t0: float) -> None:
    """the patches (labels: 1.. a patch, 0 none; kind_of: each patch's kind) written as OUT, whole and then renamed (also
    grassclear.py's, after it clears grass deleted in the editor)"""
    h, w = labels.shape
    n = len(kind_of)
    lab, rj, ri0, ri1 = runs_of(labels)
    start = np.searchsorted(lab, np.arange(1, n + 2)).astype(np.uint32)
    assert start[-1] == len(lab)
    box = np.zeros((n, 4), np.uint16)
    box[:, 0] = np.minimum.reduceat(ri0, start[:-1])
    box[:, 1] = np.minimum.reduceat(rj, start[:-1])
    box[:, 2] = np.maximum.reduceat(ri1 - 1, start[:-1])
    box[:, 3] = np.maximum.reduceat(rj, start[:-1])
    area = np.add.reduceat((ri1 - ri0).astype(np.uint32), start[:-1]).astype(np.uint32)
    runs = np.stack([rj, ri0, ri1], 1).astype(np.uint16)
    kinds = np.zeros((n + 3) // 4 * 4, np.uint8)
    kinds[:n] = kind_of
    head = struct.pack("<8I", 0x31505247, w, h, n, len(runs), int(bounds[0]) & 0xFFFFFFFF, int(bounds[3]) & 0xFFFFFFFF, int(res))
    raw = b"".join([head, kinds.tobytes(), box.tobytes(), area.tobytes(), start.tobytes(), runs.tobytes()])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT.with_suffix(".bin.tmp")
    tmp.write_bytes(gzip.compress(raw, 9, mtime=0))
    tmp.replace(OUT)
    big = np.sort(area)[::-1][:3] * res * res / 1e4
    print(f"  {n} patches, {len(runs)} runs, {len(raw) / 1e6:.1f} MB raw, {OUT.stat().st_size / 1e6:.2f} MB gzipped; largest "
          f"{', '.join(f'{a:.0f}' for a in big)} ha ({time.time() - t0:.0f} s)", file=sys.stderr)


if __name__ == "__main__":
    run()
