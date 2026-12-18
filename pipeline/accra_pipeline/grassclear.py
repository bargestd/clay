"""Grass areas deleted in the editor, cleared from the city's data (Kobina, 17 Dec 2026: "delete means delete totally
from the data we have. clear it completely to recover the storage it takes").

A grass area the editor picks is a patch of the grasspatches stage: cells of the 10 m ground classes that grow grass
(grass, sparse, forest floor, wetland). Deleting it makes those cells bare earth in the data itself, so nothing about it
is kept anywhere (no record in world.json) and every reader sees it gone:
  - the stage's ground classes (pipeline/cache/stage/ground.npz: what the pack stage writes ground.bin from, and the
    grasspatches stage reads), so a later pipeline run keeps it gone;
  - the game's ground classes (public/data/v1/ground.bin: the terrain's grass colour and texture, the blades, the
    minimap), and its size in the manifest;
  - the editor's patches (public/data/v1/ground/grass_patches.bin): the cells cleared taken out of the patches they were
    in, a patch with none left gone, the rest numbered again.
Only the ground stage (made from the satellite and OSM again) would bring the grass back.

A delete undone after the Save that cleared it (Kobina, 17 Dec 2026: "even after save, we should be able to restore a
grass patch that was deleted because there should be info about it in the undo history") puts its cells' classes
back as they were, and its cells back into the patches' file as patches of their own (one a kind).

Each file is written whole and renamed. Called by the dev server on the editor's Save (tools/vite.world.ts, POST
/__grass): stdin JSON {"runs": [[row, first, past the last], ...], "restore": [{"runs": [...], "cls": [class of each
cell, in the runs' order]}, ...]} in the ground classes' grid (rows north to south); the last line of stdout is
`grassclear {json}` (cells cleared and put back, the files' sizes before and after).
  uv run python -m accra_pipeline.grassclear < runs.json
"""
from __future__ import annotations

import gzip
import json
import os
import struct
import sys
import time

import numpy as np

from .grasspatches import OUT as PATCHES, write_index
from .pack import DATA_VERSION, OUT as V1, container, write
from .frame import DETAIL

from .fetch import CACHE

STAGE = CACHE / "stage"
GROWS = (2, 3, 4, 6)     # ground.py: grass, leaves (forest floor), sparse, mud (wetland)
EARTH = 1
CLASS_NAMES = ["laterite", "earth", "grass", "leaves", "sparse", "sand", "mud", "rock", "concrete", "water"]


def read_patches() -> tuple[np.ndarray, list[int], np.ndarray, float]:
    """the editor's patches as a grid of labels (1.. a patch, 0 none), each patch's kind, the bounds and the cell"""
    raw = gzip.decompress(PATCHES.read_bytes())
    magic, w, h, n, nr, x0, y1, cell = struct.unpack_from("<8I", raw, 0)
    assert magic == 0x31505247, "not a patch file"
    o = 32
    kinds = np.frombuffer(raw, np.uint8, n, o).tolist(); o += (n + 3) // 4 * 4
    o += n * 8 + n * 4                                   # boxes, areas
    start = np.frombuffer(raw, np.uint32, n + 1, o); o += (n + 1) * 4
    runs = np.frombuffer(raw, np.uint16, nr * 3, o).reshape(-1, 3).astype(np.int64)
    lens = runs[:, 2] - runs[:, 1]
    of = np.repeat(np.arange(n, dtype=np.int32), np.diff(start).astype(np.int64))
    total = int(lens.sum())
    cols = np.arange(total) - np.repeat(np.cumsum(lens) - lens, lens) + np.repeat(runs[:, 1], lens)
    labels = np.zeros((h, w), np.int32)
    labels[np.repeat(runs[:, 0], lens), cols] = np.repeat(of + 1, lens)
    x0 = struct.unpack("<i", struct.pack("<I", x0))[0]
    y1 = struct.unpack("<i", struct.pack("<I", y1))[0]
    return labels, kinds, np.array([x0, 0, 0, y1]), float(cell)


# a ground class -> the kind of patch it is in (grasspatches.KINDS)
KIND_OF = {2: 1, 4: 1, 3: 2, 6: 3}


def cells_of(runs, h: int, w: int) -> np.ndarray:
    """the flat cell indices of runs (row, first, past the last), in their order"""
    out = [np.arange(max(0, a), min(w, b), dtype=np.int64) + j * w for j, a, b in runs if 0 <= j < h]
    return np.concatenate(out) if out else np.zeros(0, np.int64)


def run(runs: list[list[int]], restore: list[dict] | None = None) -> dict:
    t0 = time.time()
    src = STAGE / "ground.npz"
    with np.load(src) as z:
        d = {k: z[k] for k in z.files}
    g = d["ground"]
    h, w = g.shape
    flat = g.reshape(-1)
    mask = np.zeros((h, w), bool)
    mask.reshape(-1)[cells_of(runs, h, w)] = True
    sel = mask & np.isin(g & 15, GROWS)
    cleared = int(sel.sum())
    g[sel] = (g[sel] & 0xF0) | EARTH
    # (deletes undone: each cell's class as it was, where the clear made it earth)
    back: list[tuple[np.ndarray, np.ndarray]] = []
    for r in restore or []:
        c = cells_of(r.get("runs") or [], h, w)
        k = np.asarray(r.get("cls") or [], np.uint8)
        if len(k) != len(c):
            raise ValueError(f"restore: {len(c)} cells, {len(k)} classes")
        ok = ((flat[c] & 15) == EARTH) & np.isin(k & 15, GROWS)
        c, k = c[ok], k[ok] & 15
        flat[c] = (flat[c] & 0xF0) | k
        back.append((c, k))
    restored = int(sum(len(c) for c, _ in back))
    out = {"cells": cleared, "restored": restored, "asked": int(mask.sum())}
    if not cleared and not restored:
        return out
    d["ground"] = g

    # the stage's classes (their counts in its stats as well)
    stats = json.loads(str(d["stats"]))
    stats["classes"] = {CLASS_NAMES[c]: int(((g & 15) == c).sum()) for c in range(10)}
    d["stats"] = np.array(json.dumps(stats))
    before = {"ground.npz": src.stat().st_size}
    tmp = src.with_name("ground.tmp.npz")
    np.savez_compressed(tmp, **d)
    os.replace(tmp, src)

    # the game's (as pack.py writes it), and its size in the manifest
    gb = V1 / "ground.bin"
    before["ground.bin"] = gb.stat().st_size if gb.exists() else 0
    gmeta = {"kind": "ground", "version": DATA_VERSION, "rowOrder": "north-first", "classes": CLASS_NAMES,
             "grids": {"ground": {"bounds": DETAIL, "shape": list(g.shape), "res": float(d["res"])}},
             "packing": "class in the low nibble, building coverage 0..15 in the high nibble"}
    tmpb = gb.with_name("ground.bin.tmp")
    g_bytes = write(tmpb, container(gmeta, {"ground": g.astype(np.uint8)}))
    os.replace(tmpb, gb)
    man = V1 / "manifest.json"
    if man.exists():
        m = json.loads(man.read_text())
        if isinstance(m.get("bytes"), dict):
            m["bytes"]["ground"] = g_bytes
            tmpm = man.with_name("manifest.json.tmp")
            tmpm.write_text(json.dumps(m, ensure_ascii=False, indent=1))
            os.replace(tmpm, man)

    # the editor's patches: the cells cleared out of them, the empty ones gone, the rest numbered again
    before["grass_patches.bin"] = PATCHES.stat().st_size if PATCHES.exists() else 0
    if PATCHES.exists():
        labels, kinds, bounds, cell = read_patches()
        n0 = len(kinds)
        kinds = list(kinds)
        labels[sel] = 0
        # (the cells put back: patches of their own, one a kind an area)
        lf = labels.reshape(-1)
        for c, k in back:
            for kind in sorted({KIND_OF[int(x)] for x in np.unique(k)}):
                kinds.append(kind)
                lf[c[np.vectorize(KIND_OF.get)(k) == kind]] = len(kinds)
        left = np.unique(labels[labels > 0])
        remap = np.zeros(len(kinds) + 1, np.int32)
        remap[left] = np.arange(1, len(left) + 1, dtype=np.int32)
        labels = remap[labels]
        kind_of = [kinds[k - 1] for k in left.tolist()]
        write_index(labels, kind_of, bounds, cell, t0)
        out["patches"] = [n0, len(kind_of)]
    after = {"ground.npz": src.stat().st_size, "ground.bin": gb.stat().st_size, "grass_patches.bin": PATCHES.stat().st_size if PATCHES.exists() else 0}
    out.update(before=before, after=after, seconds=round(time.time() - t0, 1))
    return out


if __name__ == "__main__":
    req = json.load(sys.stdin)
    res = run(req.get("runs") or [], req.get("restore") or [])
    print(f"grassclear {json.dumps(res)}")
