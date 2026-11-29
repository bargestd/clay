"""The local rebuild's cache (docs/worklog/local-rebuild-session.md): the stages' pure per-piece work kept by what it
reads, so a rebuild after one change computes again only the pieces whose inputs changed.

Off unless ACCRA_MEMO=<dir> is set (tools/rebuild/rebuild.py --local sets it). Off, nothing here runs: the stages call
their pools exactly as before, which is the full build (prod) path.

A piece's key is a hash (blake2b, 128 bits) of every input it reads, in the order it reads them (geometry as WKB, arrays
as their bytes, anything else pickled), plus the stage's version: the source of the modules its code is in and the
versions of Python, numpy, shapely and GEOS. Any change to those modules misses every piece of that stage. A hit loads
the result the piece's first computation stored, pickled; a miss computes it as the stage would and stores it.

  roads.tiles  one batch of 16 chunks of roads._tiles (the batches the stage's pool maps), keyed by each chunk's inputs:
               every geometry of the stage's shared trees within the chunk and its margin, as _tiles queries them, and the
               city-wide pieces it reads whole (the cuttings' unions, the water, the cover raster). Cached per batch,
               not per chunk, so the result comes back from the workers as the same objects (pickled together) as a full
               run's and roads.pkl is the same file byte for byte.
  plots.tiles  one tile of plots.do_tile, keyed by its compounds (own and near, as do_tile finds them) and every
               footprint, street polygon, barrier and centre line within PLOTS_REACH of their footprints, with their
               indices (the walls carry their house's index, and ties are broken by index).

The store: <dir>/<stage>/<kk>/<key>.pkl, each written to a temporary file and renamed. Each run lists the keys it
used (<dir>/<stage>/gen-<n>.txt); entries no longer in the newest KEEP lists are removed at the end of the run.
"""
from __future__ import annotations

import hashlib
import os
import pickle
import sys
import time
from pathlib import Path

import numpy as np
import shapely

DIR = os.environ.get("ACCRA_MEMO") or ""
ON = bool(DIR)
KEEP = 2                     # generations of keys kept per stage
PLOTS_REACH = 120.0          # m round a tile's compounds' footprints (plots reach 38 m out, streets 30 m, axes 55 m)

_HERE = Path(__file__).resolve().parent
_versions: dict[str, bytes] = {}


def version(stage: str, modules: tuple[str, ...]) -> bytes:
    """the stage's version: its modules' source and the libraries'"""
    v = _versions.get(stage)
    if v is None:
        h = hashlib.blake2b(digest_size=16)
        h.update(f"{stage}|{sys.version}|{np.__version__}|{shapely.__version__}|{shapely.geos_version_string}|".encode())
        for m in modules:
            h.update((_HERE / f"{m}.py").read_bytes())
        v = _versions[stage] = h.digest()
    return v


class H:
    """a key being built"""

    def __init__(self, *parts):
        self.h = hashlib.blake2b(digest_size=16)
        for p in parts:
            self.obj(p)

    def raw(self, b: bytes) -> None:
        self.h.update(len(b).to_bytes(8, "little"))
        self.h.update(b)

    def obj(self, o) -> None:
        if isinstance(o, shapely.Geometry):
            self.raw(b"G" + shapely.to_wkb(o))
        elif isinstance(o, np.ndarray) and o.dtype != object:
            self.raw(f"A{o.dtype.str}{o.shape}".encode() + np.ascontiguousarray(o).tobytes())
        elif isinstance(o, (bytes, bytearray)):
            self.raw(b"B" + bytes(o))
        else:
            self.raw(b"P" + pickle.dumps(o, protocol=5))

    def geoms(self, gs) -> None:
        """geometries in order (an object array or a list)"""
        gs = np.asarray(gs, dtype=object) if not isinstance(gs, np.ndarray) else gs
        self.raw(b"L" + len(gs).to_bytes(8, "little"))
        if len(gs):
            for w in shapely.to_wkb(gs):
                self.raw(w)

    def hex(self) -> str:
        return self.h.hexdigest()


def _path(stage: str, key: str) -> Path:
    return Path(DIR) / stage / key[:2] / f"{key}.pkl"


def load(stage: str, key: str) -> bytes | None:
    """the stored result as pickled, or None. A hit goes back to the stage's main process as these bytes and is unpickled
    there, so its objects share what a result fresh from a worker shares (key strings, numpy dtypes: one per result),
    and what the main process pickles from them is the same file byte for byte"""
    try:
        return _path(stage, key).read_bytes()
    except FileNotFoundError:
        return None


class Blob(bytes):
    """a result still pickled (a cache hit), unpickled by the main process"""


def _value(v):
    return pickle.loads(v) if isinstance(v, Blob) else v


def store(stage: str, key: str, value) -> None:
    p = _path(stage, key)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(f"{p.name}.{os.getpid()}.tmp")
    tmp.write_bytes(pickle.dumps(value, protocol=pickle.HIGHEST_PROTOCOL))
    os.replace(tmp, p)


def finish(stage: str, keys: list[str], hits: int, seconds: float) -> None:
    """a run's keys listed as the newest generation; entries in none of the newest KEEP generations removed; told"""
    d = Path(DIR) / stage
    d.mkdir(parents=True, exist_ok=True)
    gens = sorted(d.glob("gen-*.txt"), key=lambda p: int(p.stem[4:]))
    n = int(gens[-1].stem[4:]) + 1 if gens else 1
    (d / f"gen-{n}.txt").write_text("\n".join(keys) + "\n")
    gens = sorted(d.glob("gen-*.txt"), key=lambda p: int(p.stem[4:]))
    for g in gens[:-KEEP]:
        g.unlink()
    keep = set()
    for g in gens[-KEEP:]:
        keep.update(g.read_text().split())
    gone = 0
    for p in d.glob("*/*.pkl"):
        if p.stem not in keep:
            p.unlink()
            gone += 1
    print(f"  memo {stage}: {hits} of {len(keys)} pieces from the cache, {len(keys) - hits} computed ({seconds:.0f} s); "
          f"{gone} old entries removed", file=sys.stderr, flush=True)
    stats = Path(DIR) / "last-run.json"
    try:
        import json
        s = json.loads(stats.read_text()) if stats.exists() else {}
        s[stage] = {"pieces": len(keys), "hits": hits, "seconds": round(seconds, 1), "at": time.time()}
        stats.write_text(json.dumps(s, indent=1) + "\n")
    except (OSError, ValueError):
        pass


# ---------------------------------------------------------------------------------------------- roads.tiles
_ROADS_MODULES = ("roads", "common", "frame")
#: _T's entries: (geometries, tree[, per-item values]) queried by area; the ones read whole; anything else is an error
#: (a new input _tiles reads must be added to the key, or the cache would reuse pieces that no longer hold)
_TREES = ("sw", "kz", "uk", "sh", "rl", "bld", "md", "dfp", "dend", "kp", "dr", "ld", "deck", "swm")
_WHOLE = ("cut", "water", "cover")
_whole_key: dict[int, bytes] = {}


def _roads_whole(T: dict) -> bytes:
    """the city-wide pieces _tiles reads (hashed once a worker)"""
    k = _whole_key.get(id(T))
    if k is None:
        h = H()
        for name in _WHOLE:
            v = T[name]
            if name == "cut":
                for g in v:
                    h.obj(g)
            else:
                h.obj(v)
        k = _whole_key[id(T)] = h.h.digest()
    return k


def _roads_cell(T: dict, ci: int, cj: int, h: H) -> None:
    from .frame import CHUNK, DETAIL
    from .roads import MARGIN
    x0, y0 = DETAIL[0] + ci * CHUNK, DETAIL[1] + cj * CHUNK
    rect = shapely.box(x0, y0, x0 + CHUNK, y0 + CHUNK)
    big = shapely.box(x0 - MARGIN, y0 - MARGIN, x0 + CHUNK + MARGIN, y0 + CHUNK + MARGIN)
    h.obj((ci, cj))
    for m in sorted(T["mat"]):
        g, tree = T["mat"][m]
        hit = tree.query(big, predicate="intersects")
        h.obj(int(m))
        h.geoms(np.asarray(g, dtype=object)[hit] if len(hit) else [])
    for name in _TREES:
        v = T.get(name)
        h.obj(name)
        if v is None:
            h.obj(None)
            continue
        src, tree = v[0], v[1]
        if tree is None or not len(src):
            h.obj(("empty", len(src)))
            continue
        for area in ((big, rect) if name in ("ld", "deck") else (big,)):
            # the items in the order the tree gives them, as _tiles reads them (not their indices: a road's polygons
            # more or fewer elsewhere shifts every later index and changes nothing here)
            hit = tree.query(area, predicate="intersects")
            h.obj(len(hit))
            for i in hit:
                it = src[i]
                h.obj(it)
                if len(v) > 2:
                    h.obj(v[2][i])


def _roads_batch(cells: list):
    from . import roads
    T = roads._T
    unknown = set(T) - set(_TREES) - set(_WHOLE) - {"mat"}
    if unknown:
        raise RuntimeError(f"memo roads.tiles: _tiles reads {sorted(unknown)}, which its key does not cover (memo.py)")
    h = H(version("roads.tiles", _ROADS_MODULES))
    h.raw(_roads_whole(T))
    for ci, cj in cells:
        _roads_cell(T, ci, cj, h)
    key = h.hex()
    got = load("roads.tiles", key)
    if got is not None:
        return Blob(got), key, 1
    got = roads._tiles(cells)
    store("roads.tiles", key, got)
    return got, key, 0


def roads_tiles(pool, batches: list) -> list:
    """roads.py: `pool.map(_tiles, batches, chunksize=1)`, each batch from the cache when its inputs are"""
    t0 = time.time()
    res = pool.map(_roads_batch, batches, chunksize=1)
    finish("roads.tiles", [k for _, k, _ in res], sum(h for _, _, h in res), time.time() - t0)
    return [_value(r) for r, _, _ in res]


# ---------------------------------------------------------------------------------------------- plots.tiles
_PLOTS_MODULES = ("plots", "typology", "common", "frame", "clearance")


def _plots_key(tile) -> str:
    from . import plots
    G = plots.G
    polys, lab, cx, cy, walled, members, tree = (G[k] for k in ("polys", "lab", "cx", "cy", "walled", "members", "poly_tree"))
    own = G["tile_roots"][tile]
    h = H(version("plots.tiles", _PLOTS_MODULES), tuple(tile), own)
    # (the compounds do_tile works out, found as it finds them)
    ob = np.concatenate([members[r] for r in own])
    bx = shapely.bounds(polys[ob])
    x0, y0, x1, y1 = bx[:, 0].min(), bx[:, 1].min(), bx[:, 2].max(), bx[:, 3].max()
    SM, PM = plots.SITE_MARGIN, plots.PLOT_MARGIN
    sb = np.sort(tree.query(shapely.box(x0 - SM, y0 - SM, x1 + SM, y1 + SM), predicate="intersects"))
    near = walled[sb] & (cx[sb] > x0 - PM) & (cx[sb] < x1 + PM) & (cy[sb] > y0 - PM) & (cy[sb] < y1 + PM)
    roots = np.unique(np.r_[lab[sb[near]], own])
    h.obj(sb.astype(np.int64))
    h.obj(roots.astype(np.int64))
    for r in roots:
        h.obj(members[int(r)].astype(np.int64))
    wm = np.concatenate([members[int(r)] for r in roots])
    bw = shapely.bounds(polys[wm])
    R = PLOTS_REACH
    region = shapely.box(min(bw[:, 0].min(), x0 - SM) - R, min(bw[:, 1].min(), y0 - SM) - R,
                         max(bw[:, 2].max(), x1 + SM) + R, max(bw[:, 3].max(), y1 + SM) + R)
    bi = tree.query(region, predicate="intersects")
    h.obj(bi.astype(np.int64))
    h.geoms(polys[bi])
    for k in ("cx", "cy", "typ", "ctx", "key", "area", "walled", "lab", "pal"):
        h.obj(np.asarray(G[k])[bi])
    # the street polygons, barriers and centre lines here: in the order their trees give them (do_tile unions them in
    # that order: a tile came out different with the same barriers in the same array order but a tree built after
    # other roads changed, scratchpad bin/tileprobe.py, 16 Nov), and the order of their indices (ties in do_tile's
    # nearest street go by index), but not the indices themselves (one road's polygons more or fewer shifts them all:
    # 30 of 30 tiles the same with one item taken out far away, bin/permprobe.py)
    for gk, tk in (("street_polys", "street_tree"), ("bars", "bar_tree"), ("cl", "cl_tree")):
        hit = G[tk].query(region, predicate="intersects")
        h.obj(gk)
        h.obj(np.argsort(hit, kind="stable").astype(np.int64))
        h.geoms(G[gk][hit])
    return h.hex()


def _plots_job(tile):
    from . import plots
    key = _plots_key(tile)
    got = load("plots.tiles", key)
    if got is not None:
        return tile, Blob(got), key, 1
    got = plots.do_tile(tile)
    store("plots.tiles", key, got)
    return tile, got, key, 0


def plots_tiles(pool, tiles: list):
    """plots.py: `pool.imap_unordered(tile_job, tiles)`, each tile from the cache when its inputs are"""
    t0 = time.time()
    keys, hits = [], 0
    for tile, got, key, hit in pool.imap_unordered(_plots_job, tiles):
        keys.append(key)
        hits += hit
        yield tile, _value(got)
    finish("plots.tiles", sorted(keys), hits, time.time() - t0)


_MAPPED: dict = {}


def _mapped_part(span: tuple[int, int]) -> list:
    """each wall's pieces left by the difference, as WKB (the wall dicts are made in the main process, as the loop
    makes them, so they share their keys as its do)"""
    walls, mu, pieces = _MAPPED["walls"], _MAPPED["mu"], _MAPPED["pieces"]
    from shapely.geometry import LineString
    return [[shapely.to_wkb(pc) for pc in pieces(LineString(w["xy"]).difference(mu))] for w in walls[span[0]:span[1]]]


def mapped_kept(walls: list, mu, pieces) -> list:
    """plots.py's 'mapped walls win' loop (each generated wall less the mapped walls' buffers: about 230 s on one
    process), the same operation on every wall in the same order, spread over forked processes. (Taking the walls the
    buffers do not touch as they are is not the same: GEOS nodes a line in a difference even with a shape it misses,
    which moves vertices and splits self-crossing walls.)"""
    from multiprocessing import get_context
    t0 = time.time()
    _MAPPED.update(walls=walls, mu=mu, pieces=pieces)
    step = 20000
    spans = [(a, min(a + step, len(walls))) for a in range(0, len(walls), step)]
    workers = max(1, min(9, (os.cpu_count() or 4) - 2))
    try:
        with get_context("fork").Pool(workers) as pool:
            parts = pool.map(_mapped_part, spans, chunksize=1)
    finally:
        _MAPPED.clear()
    print(f"  memo: mapped walls cut from {len(walls):,} walls on {workers} processes ({time.time() - t0:.0f} s)",
          file=sys.stderr, flush=True)
    kept = []
    for (a, _b), part in zip(spans, parts):
        for w, wkbs in zip(walls[a:], part):
            for pc in shapely.from_wkb(wkbs) if wkbs else ():
                if pc.length >= 1.0:
                    kept.append({**w, "xy": np.asarray(pc.coords)})
    return kept
