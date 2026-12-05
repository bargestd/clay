"""The live road preview's core: the roads stage (the root's copy of roads.py, the same code as the tree's with the
preview's hooks: hooks.py) run on the roads round an edit, from a process that keeps the city's inputs at hand.

    live = Live(root, tree)      # root: made by root.make
    live.load()                  # the city's OSM roads, points, areas and lines; the buildings in tiles on disk
    live.pairs = ...             # the classifier's training pairs from the whole city (capture.py, once a bake)
    job = live.start(city, bridges, cells, box)   # a child process
    out = live.finish(job)       # {"chunks": {(ci, cj): chunk record}, "stats", "s"}

Why it gives what the bake gives: the stage reads the roads that reach into a box round the edited chunks (300 m
round them, over the whole of each road and WAY_REACH round it, and over the whole of every hand-laid site it reaches
into), with the edits as they are on the page; what it lays out for the edited chunks then equals a whole-city run
(tested against one, tools/roads/live/test.py). The classifier that picks paved or unpaved is trained on the city's
pairs (captured from a run of the whole city) with the window's roads' own pairs in their place.
"""
from __future__ import annotations

import json
import os
import pickle
import shutil
import subprocess
import sys
import time
from pathlib import Path

import numpy as np


class Job:
    def __init__(self, pid: int, fd: int, cells: set, box: tuple, t: float):
        self.pid, self.fd, self.cells, self.box, self.t = pid, fd, cells, box, t


class Live:
    WAY_REACH = 100.0        # m round a road in the window: what decides it (its other carriageway near its middle,
    # slips beside it, welds near bridges) lies along all of it
    SITE_MODULES = ("viaducts", "cuts", "earthworks", "railbridges")
    SITE_REACH = 300.0       # m round a hand-laid site's ways: the roads it reads beside them
    TILE = 1000.0            # m: the buildings' tiles on disk

    def __init__(self, root: Path, tree: Path):
        self.root, self.tree = root, tree
        self.pipe = root / "pipeline"
        if str(self.pipe) not in sys.path:
            sys.path.insert(0, str(self.pipe))
        import accra_pipeline.roads as roads   # (the root's own copy, with the hooks)
        from accra_pipeline import pack
        from accra_pipeline.frame import CHUNK, DETAIL
        self.roads, self.pack, self.CHUNK, self.DETAIL = roads, pack, CHUNK, DETAIL
        self.stage = self.pipe / "cache" / "stage"
        self.tree_stage = tree / "pipeline" / "cache" / "stage"
        self.live_dir = tree / "pipeline" / "cache" / "live"
        self.city = None
        self.pairs = None
        self.want_cells: set | None = None
        self.window_ids: set | None = None
        self.other: dict = {}            # edited roads outside the window: their training pairs, as their windows made them
        self.edited_ways: set = set()    # the roads this window's edits change
        self.own: dict = {}              # ... their pairs as this window makes them, where they differ from the city's
        self._sites = None
        self._world_written = None

    # ------------------------------------------------------------------------------------------- the city
    def load(self) -> None:
        t = time.time()
        with open(self.tree_stage / "osm.pkl", "rb") as f:
            osm = pickle.load(f)
        # (the stage never reads OSM's buildings or parts: the buildings it reads are buildings.pkl's)
        osm["buildings"], osm["parts"] = [], []
        import shapely
        rb = np.array([(a[:, 0].min(), a[:, 1].min(), a[:, 0].max(), a[:, 1].max()) for a in (np.asarray(r[2]) for r in osm["roads"])])
        pb = np.array([(p[2], p[3]) for p in osm["points"]]) if osm["points"] else np.zeros((0, 2))
        ab = shapely.bounds(np.array([a[2] for a in osm["areas"]], dtype=object)) if osm["areas"] else np.zeros((0, 4))
        from areas import Places
        self.city = {"osm": osm, "rb": rb, "pb": pb, "ab": ab, "order": {int(r[0]): i for i, r in enumerate(osm["roads"])}}
        self.places = Places(osm)
        self._tiles()
        self._quick()
        self._grid()
        print(f"live: city at hand in {time.time() - t:.1f} s ({len(osm['roads'])} roads)", file=sys.stderr, flush=True)

    def _quick(self) -> None:
        """two things the stage does every run made quick here, with the same results to the bit (in this process and
        its runs only; the root's modules, never the tree's):
          - the Sentinel-2 images the classifier samples (S2Sampler: 1 s a run) loaded once, kept while their files are
            as they were, and shared with every run (forked: nothing copied);
          - cuts.catmull for one point (ground_at: some 15,000 calls a run, each paying numpy's cost for small arrays,
            2.5 s) in plain floats: the same operations in the same order, so the same doubles (quick_check)."""
        R = self.roads
        from accra_pipeline import cuts
        base = R.S2Sampler
        if not getattr(base, "_kept", False):
            kept: dict = {}

            class Kept(base):
                _kept = True

                def __init__(s, path=None):
                    p = Path(path or R.STAGE / "s2_composite.npz")
                    st = p.stat()
                    k = (str(p), st.st_size, st.st_mtime_ns)
                    if k not in kept:
                        o = base.__new__(base)
                        base.__init__(o, path)
                        kept[k] = o.__dict__
                    s.__dict__.update(kept[k])
            R.S2Sampler = Kept
            R.S2Sampler()
            R.S2Sampler(R.STAGE / "s2_part0.npz")
        if not getattr(cuts.catmull, "_quick", False):
            dtm = np.asarray(np.load(R.STAGE / "terrain.npz")["dtm"], np.float64)
            bad = quick_check(cuts.catmull, dtm, 2000)
            if bad:
                print(f"live: the quick ground heights differ from cuts.catmull at {bad} of 2000 points: left off", file=sys.stderr, flush=True)
            else:
                cuts.catmull = quick_catmull(cuts.catmull, cuts.DETAIL, cuts.DTM_RES)

    def _tiles(self) -> None:
        """buildings.pkl in TILE-metre tiles on disk (each building in every tile its box reaches, with its index);
        their boxes in memory. Split again (in a child) when buildings.pkl changes."""
        src = self.tree_stage / "buildings.pkl"
        s = src.stat()
        stamp = f"{s.st_size}:{s.st_mtime_ns}"
        d = self.live_dir / "btiles"
        try:
            ok = (d / "stamp").read_text() == stamp
        except OSError:
            ok = False
        if not ok:
            t = time.time()
            tmp = d.with_name("btiles.tmp")
            shutil.rmtree(tmp, ignore_errors=True)
            tmp.mkdir(parents=True)
            pid = os.fork()
            if pid == 0:
                code = 1
                try:
                    import shapely
                    with open(src, "rb") as f:
                        B = pickle.load(f)
                    bb = shapely.bounds(np.array([b["poly"] for b in B["buildings"]], dtype=object))
                    np.save(tmp / "bounds.npy", bb)
                    lo = np.floor(bb[:, :2] / self.TILE).astype(np.int64)
                    hi = np.floor(bb[:, 2:] / self.TILE).astype(np.int64)
                    tiles: dict = {}
                    for i in range(len(bb)):
                        for tx in range(lo[i, 0], hi[i, 0] + 1):
                            for ty in range(lo[i, 1], hi[i, 1] + 1):
                                tiles.setdefault((tx, ty), []).append(i)
                    for (tx, ty), ix in tiles.items():
                        with open(tmp / f"{tx}_{ty}.pkl", "wb") as f:
                            pickle.dump((ix, [B["buildings"][i] for i in ix]), f, protocol=pickle.HIGHEST_PROTOCOL)
                    with open(tmp / "rest.pkl", "wb") as f:
                        pickle.dump({k: v for k, v in B.items() if k != "buildings"}, f, protocol=pickle.HIGHEST_PROTOCOL)
                    (tmp / "stamp").write_text(stamp)
                    code = 0
                except BaseException:  # noqa: BLE001
                    import traceback
                    traceback.print_exc()
                finally:
                    os._exit(code)
            _, status = os.waitpid(pid, 0)
            if status:
                raise RuntimeError(f"the buildings could not be tiled (status {status})")
            shutil.rmtree(d, ignore_errors=True)
            tmp.rename(d)
            print(f"live: buildings tiled in {time.time() - t:.1f} s", file=sys.stderr, flush=True)
        self.btiles = d
        self.city["Bb"] = np.load(d / "bounds.npy")
        with open(d / "rest.pkl", "rb") as f:
            self.city["Brest"] = pickle.load(f)

    # ------------------------------------------------------------------------------------------- hand-laid sites
    def sites(self) -> list[tuple[str, tuple]]:
        """the hand-laid sites (viaducts, cuttings, earthworks, railway bridges): each one's box over the roads and
        railways it names, widened by SITE_REACH. A window that reaches into one takes the whole of it: a site run on
        part of its roads is wrong, or fails."""
        if self._sites is not None:
            return self._sites
        import importlib
        osm, rb, order = self.city["osm"], self.city["rb"], self.city["order"]
        lines = {int(l[1]): np.asarray(l[3]) for l in osm["lines"]}

        def ints(v, out):
            if isinstance(v, bool):
                return
            if isinstance(v, int):
                out.add(v)
            elif isinstance(v, dict):
                for x in v.values():
                    ints(x, out)
            elif isinstance(v, (list, tuple, set, frozenset)):
                for x in v:
                    ints(x, out)
        out = []
        for name in self.SITE_MODULES:
            mod = importlib.import_module(f"accra_pipeline.{name}")
            for key, site in getattr(mod, "SITES", {}).items():
                ids: set[int] = set()
                ints(site, ids)
                boxes = [rb[order[i]] for i in ids if i in order]
                boxes += [(a[:, 0].min(), a[:, 1].min(), a[:, 0].max(), a[:, 1].max()) for a in (lines[i] for i in ids if i in lines)]
                if not boxes:
                    continue
                b = np.array(boxes)
                r = self.SITE_REACH
                out.append((f"{name}.{key}", (b[:, 0].min() - r, b[:, 1].min() - r, b[:, 2].max() + r, b[:, 3].max() + r)))
        self._sites = out
        return out

    # ------------------------------------------------------------------------------------------- the window
    def cells_box(self, cells) -> tuple:
        C, D = self.CHUNK, self.DETAIL
        xs = [D[0] + ci * C for ci, _ in cells]
        ys = [D[1] + cj * C for _, cj in cells]
        return (min(xs), min(ys), max(xs) + C, max(ys) + C)

    MODE = os.environ.get("LIVE_WINDOW", "near")     # "near": round each road; "box": round all of them at once
    GRID = 50.0              # m: the window's cells (what lies in them is read: points, areas, buildings)

    def _grid(self) -> None:
        """the window's grid over the city, every road's line in it (the cells it passes through), and each hand-laid
        site's roads and the cells within SITE_REACH of their lines and railways"""
        if getattr(self, "g0", None) is not None:
            return
        t = time.time()
        rb, Bb = self.city["rb"], self.city["Bb"]
        lo = np.minimum(rb[:, :2].min(0), Bb[:, :2].min(0)) - 2000.0
        hi = np.maximum(rb[:, 2:].max(0), Bb[:, 2:].max(0)) + 2000.0
        self.g0 = lo
        self.gn = np.ceil((hi - lo) / self.GRID).astype(int) + 1
        self.rptr, self.rcells = self._raster([np.asarray(r[2], np.float64) for r in self.city["osm"]["roads"]])
        order = self.city["order"]
        lines = {int(l[1]): np.asarray(l[3], np.float64) for l in self.city["osm"]["lines"]}
        roads = self.city["osm"]["roads"]
        self.site_roads = []
        for name, box in self.sites():
            mod, key = name.split(".", 1)
            import importlib
            site = getattr(importlib.import_module(f"accra_pipeline.{mod}"), "SITES", {}).get(key)
            ids: set[int] = set()
            self._ints(site, ids)
            ix = np.array(sorted(order[i] for i in ids if i in order), np.int64)
            _, cells = self._raster([np.asarray(roads[i][2], np.float64) for i in ix] + [lines[i] for i in ids if i in lines])
            m = np.zeros(tuple(self.gn), bool)
            m.ravel()[cells] = True
            self.site_roads.append((name, ix, np.flatnonzero(self._widen(m, self.SITE_REACH))))
        print(f"live: grid of {self.gn[0]} x {self.gn[1]} cells, {len(self.rcells)} road cells, in {time.time() - t:.1f} s", file=sys.stderr, flush=True)

    def _raster(self, xys: list) -> tuple:
        """the grid cells each line passes through (sampled at a quarter of a cell): (ptr, flat cells), line k's in
        cells[ptr[k]:ptr[k + 1]], each line's sorted and unique"""
        G, g0, n1 = self.GRID, self.g0, int(self.gn[1])
        if not xys:
            return np.zeros(1, np.int64), np.zeros(0, np.int64)
        P = np.concatenate(xys)
        k = np.repeat(np.arange(len(xys)), [len(a) for a in xys])
        a, b, ka = P[:-1], P[1:], k[:-1]
        seg = k[1:] == ka
        a, b, ka = a[seg], b[seg], ka[seg]
        n = np.maximum(1, np.ceil(np.hypot(*(b - a).T) / (G / 4)).astype(np.int64))
        si = np.repeat(np.arange(len(a)), n + 1)
        tt = (np.arange(len(si)) - np.repeat(np.cumsum(n + 1) - (n + 1), n + 1)) / np.repeat(n, n + 1)
        pts = np.concatenate([a[si] + (b[si] - a[si]) * tt[:, None], P])
        kk = np.concatenate([ka[si], k])
        i = np.clip(np.floor((pts[:, 0] - g0[0]) / G).astype(np.int64), 0, self.gn[0] - 1)
        j = np.clip(np.floor((pts[:, 1] - g0[1]) / G).astype(np.int64), 0, n1 - 1)
        key = np.unique(kk * (int(self.gn[0]) * n1) + i * n1 + j)
        line = key // (int(self.gn[0]) * n1)
        ptr = np.searchsorted(line, np.arange(len(xys) + 1))
        return ptr, key % (int(self.gn[0]) * n1)

    def _widen(self, m: np.ndarray, r: float) -> np.ndarray:
        """the cells within r of a marked one (a square of cells: never less than r)"""
        from scipy import ndimage
        k = int(np.ceil(r / self.GRID)) + 1
        ii, jj = np.nonzero(m)
        if not len(ii):
            return m
        i0, j0 = max(ii.min() - k, 0), max(jj.min() - k, 0)
        i1, j1 = min(ii.max() + k + 1, m.shape[0]), min(jj.max() + k + 1, m.shape[1])
        out = np.zeros_like(m)
        out[i0:i1, j0:j1] = ndimage.maximum_filter(m[i0:i1, j0:j1], size=2 * k + 1)
        return out

    def _lines_in(self, m: np.ndarray) -> np.ndarray:
        """whether each road's line passes through a marked cell"""
        h = m.ravel()[self.rcells].astype(np.int32)
        return np.add.reduceat(h, self.rptr[:-1]) > 0

    def _lines_mark(self, m: np.ndarray, sel: np.ndarray) -> None:
        """the cells of the selected roads' lines marked"""
        ix = np.flatnonzero(sel)
        if not len(ix):
            return
        lens = self.rptr[ix + 1] - self.rptr[ix]
        at = np.repeat(self.rptr[ix], lens) + (np.arange(lens.sum()) - np.repeat(np.cumsum(lens) - lens, lens))
        m.ravel()[self.rcells[at]] = True

    @staticmethod
    def _ints(v, out):
        if isinstance(v, bool):
            return
        if isinstance(v, int):
            out.add(v)
        elif isinstance(v, dict):
            for x in v.values():
                Live._ints(x, out)
        elif isinstance(v, (list, tuple, set, frozenset)):
            for x in v:
                Live._ints(x, out)

    def _cells_of(self, boxes: np.ndarray):
        i0 = np.clip(np.floor((boxes[:, 0] - self.g0[0]) / self.GRID).astype(int), 0, self.gn[0] - 1)
        j0 = np.clip(np.floor((boxes[:, 1] - self.g0[1]) / self.GRID).astype(int), 0, self.gn[1] - 1)
        i1 = np.clip(np.floor((boxes[:, 2] - self.g0[0]) / self.GRID).astype(int), 0, self.gn[0] - 1)
        j1 = np.clip(np.floor((boxes[:, 3] - self.g0[1]) / self.GRID).astype(int), 0, self.gn[1] - 1)
        return i0, j0, i1, j1

    def _mark(self, occ: np.ndarray, boxes: np.ndarray, r: float = 0.0) -> None:
        if not len(boxes):
            return
        b = np.asarray(boxes, np.float64) + (-r, -r, r, r)
        for i0, j0, i1, j1 in zip(*self._cells_of(b)):
            occ[i0:i1 + 1, j0:j1 + 1] = True

    def _sat(self, occ: np.ndarray) -> np.ndarray:
        S = np.zeros((occ.shape[0] + 1, occ.shape[1] + 1), np.int32)
        S[1:, 1:] = occ.cumsum(0, dtype=np.int32).cumsum(1, dtype=np.int32)
        return S

    def _any(self, S: np.ndarray, boxes: np.ndarray) -> np.ndarray:
        """whether each box reaches into an occupied cell"""
        if not len(boxes):
            return np.zeros(0, bool)
        i0, j0, i1, j1 = self._cells_of(np.asarray(boxes, np.float64))
        return (S[i1 + 1, j1 + 1] - S[i0, j1 + 1] - S[i1 + 1, j0] + S[i0, j0]) > 0

    def window(self, core) -> "Window":
        """what the stage reads for the chunks in `core` (their box widened by the caller's CTX):

        near: every road whose line reaches into it, whole, and every road whose line passes within WAY_REACH of one
        of theirs (measured along the lines in GRID cells, never less: a long road's box would take in half the city);
        a hand-laid site whole, with every road within SITE_REACH of its lines, when one of its roads is among them or
        it lies within SITE_REACH of `core` (a site run on part of its roads is wrong, or fails; one with none of its
        roads is left out of the run); the points, areas and buildings within WAY_REACH of the roads taken.
        box: the box widened over the whole of every road in it and WAY_REACH round them, and over every site it
        reaches into, until it reaches into no more; all that is in it."""
        self._grid()
        rb, r = self.city["rb"], self.WAY_REACH
        occ = np.zeros(tuple(self.gn), bool)
        took: list[str] = []
        if self.MODE == "box":
            box, _ = self._box_context(core, took)
            sel = self._hit(rb, box)
            self._mark(occ, np.array([box]))
        else:
            cm = np.zeros(tuple(self.gn), bool)
            self._mark(cm, np.array([core]))
            sel = self._lines_in(cm)
            near = np.zeros_like(cm)
            self._lines_mark(near, sel)
            near = self._widen(near, r) | cm
            sel |= self._lines_in(near)
            changed = True
            while changed:
                changed = False
                for name, ix, area in self.site_roads:
                    if name in took:
                        continue
                    if (len(ix) and sel[ix].any()) or cm.ravel()[area].any():
                        took.append(name)
                        changed = True
                        sel[ix] = True
                        a = np.zeros_like(cm)
                        a.ravel()[area] = True
                        sel |= self._lines_in(a)
            occ = np.zeros_like(cm)
            self._lines_mark(occ, sel)
            occ = self._widen(occ, r) | cm
        return Window(sel, occ, self._sat(occ), took, self)

    def _box_context(self, box, took):
        rb = self.city["rb"]
        hit = self._hit(rb, box)
        if hit.any():
            b = rb[hit]
            r = self.WAY_REACH
            box = (min(box[0], b[:, 0].min() - r), min(box[1], b[:, 1].min() - r), max(box[2], b[:, 2].max() + r), max(box[3], b[:, 3].max() + r))
        box = tuple(float(v) for v in box)
        changed = True
        while changed:
            changed = False
            for name, s in self.sites():
                if name in took:
                    continue
                if s[2] >= box[0] and s[0] <= box[2] and s[3] >= box[1] and s[1] <= box[3]:
                    box = (min(box[0], s[0]), min(box[1], s[1]), max(box[2], s[2]), max(box[3], s[3]))
                    took.append(name)
                    changed = True
        return box, took

    @staticmethod
    def _hit(b: np.ndarray, box) -> np.ndarray:
        x0, y0, x1, y1 = box
        return (b[:, 2] >= x0) & (b[:, 0] <= x1) & (b[:, 3] >= y0) & (b[:, 1] <= y1)

    def _buildings(self, w: "Window") -> list:
        """buildings.pkl's buildings whose box reaches into the window, in the file's order"""
        T, G = self.TILE, self.GRID
        ii, jj = np.nonzero(w.occ)
        xs = self.g0[0] + ii * G
        ys = self.g0[1] + jj * G
        tiles = set(zip(np.floor(xs / T).astype(int).tolist(), np.floor(ys / T).astype(int).tolist()))
        tiles |= set(zip(np.floor((xs + G) / T).astype(int).tolist(), np.floor((ys + G) / T).astype(int).tolist()))
        ix: dict[int, object] = {}
        for tx, ty in tiles:
            try:
                with open(self.btiles / f"{tx}_{ty}.pkl", "rb") as f:
                    idx, bs = pickle.load(f)
            except FileNotFoundError:
                continue
            for i, b in zip(idx, bs):
                ix.setdefault(i, b)
        if not ix:
            return []
        keys = np.array(sorted(ix), np.int64)
        keep = keys[self._any(w.S, self.city["Bb"][keys])]
        return [ix[int(i)] for i in keep]

    def _write_window(self, w: "Window") -> None:
        """the stage's two big inputs cut to the window, in the root"""
        c = self.city
        osm = dict(c["osm"])
        osm["roads"] = [r for r, h in zip(c["osm"]["roads"], w.roads) if h]
        if len(c["pb"]):
            ph = self._any(w.S, np.c_[c["pb"], c["pb"]])
            osm["points"] = [p for p, h in zip(c["osm"]["points"], ph) if h]
        osm["areas"] = [a for a, h in zip(c["osm"]["areas"], self._any(w.S, c["ab"])) if h]
        B = {**c["Brest"], "buildings": self._buildings(w)}
        self.window_ids = w.ids
        for name, obj in (("osm.pkl", osm), ("buildings.pkl", B)):
            self._own(self.stage / name)
            tmp = self.stage / (name + ".tmp")
            with open(tmp, "wb") as f:
                pickle.dump(obj, f, protocol=pickle.HIGHEST_PROTOCOL)
            tmp.rename(self.stage / name)
        w.n = (len(osm["roads"]), len(osm["points"]), len(osm["areas"]), len(B["buildings"]))

    @staticmethod
    def _own(p: Path) -> None:
        if p.is_symlink():
            raise RuntimeError(f"{p} is a link: the live root must hold its own copy")

    def write_edits(self, city: dict, bridges: list | None) -> None:
        """the edits the stage reads, as the page has them: city-edits.json whole; world.json as saved, with the bridges
        drawn in the editor as the page has them (the city's own, "city-...", as saved: the stage leaves them be)"""
        d = self.root / "public" / "edits"
        self._own(d / "city-edits.json")
        (d / "city-edits.json").write_text(json.dumps(city))
        tw = self.tree / "public" / "edits" / "world.json"
        st = tw.stat()
        key = (st.st_size, st.st_mtime_ns, json.dumps(bridges, sort_keys=True) if bridges is not None else None)
        if key != self._world_written:
            W = json.loads(tw.read_text())
            if bridges is not None:
                W["bridges"] = [b for b in W.get("bridges", []) if str(b.get("id", "")).startswith("city-")] + \
                    [b for b in bridges if not str(b.get("id", "")).startswith("city-")]
            self._own(d / "world.json")
            (d / "world.json").write_text(json.dumps(W))
            self._world_written = key

    # ------------------------------------------------------------------------------------------- the hooks
    def training(self, ids, X, y, P, L, F):
        """the classifier's training pairs as a run of the whole city with these edits would have them: the city's (as
        captured), the window's roads' as the window makes them, and the edited roads outside it as their own windows
        made them (Live.other: an edit that cuts a road with a surface tag into stretches adds pairs, which moves the
        classifier for every road). In the stage's (OSM) order: a road's pieces are consecutive in both."""
        if self.pairs is None:
            raise RuntimeError("the live preview has no training pairs from the city yet")
        cid, cX, cy, cP, cL, cF = self.pairs
        sub: dict[int, list] = {}
        for i, a in enumerate(ids):
            sub.setdefault(int(a), []).append((X[i], y[i], P[i], L[i], F[i]))
        self.own = {a: sub[a] for a in self.edited_ways if a in sub and not self._as_captured(a, sub[a])}
        self.own.update({a: [] for a in self.edited_ways if a not in sub and self._captured(a)})
        for a, rows in self.other.items():
            if a not in self.window_ids:
                sub[a] = rows
        order = self.city["order"]
        far = 1 << 40
        keys = sorted(sub, key=lambda a: order.get(a, far))
        out, j = [], 0
        for i, a in enumerate(cid):
            a = int(a)
            if a in self.window_ids or a in sub:
                continue
            while j < len(keys) and order.get(keys[j], far) < order.get(a, far):
                out += sub[keys[j]]
                j += 1
            out.append((cX[i], cy[i], cP[i], cL[i], cF[i]))
        while j < len(keys):
            out += sub[keys[j]]
            j += 1
        return [r[0] for r in out], [r[1] for r in out], [r[2] for r in out], [r[3] for r in out], [r[4] for r in out]

    def _captured(self, a: int) -> list:
        if getattr(self, "_cap_by", None) is None or self._cap_for is not self.pairs:
            by: dict[int, list] = {}
            for i, w in enumerate(self.pairs[0]):
                by.setdefault(int(w), []).append(i)
            self._cap_by, self._cap_for = by, self.pairs
        cid, cX, cy, cP, cL, cF = self.pairs
        return [(cX[i], cy[i], cP[i], cL[i], cF[i]) for i in self._cap_by.get(int(a), [])]

    def _as_captured(self, a: int, rows: list) -> bool:
        cap = self._captured(a)
        if len(cap) != len(rows):
            return False
        for r, c in zip(rows, cap):
            for u, v in zip(r, c):
                if hasattr(u, "shape") or hasattr(v, "shape"):
                    if not np.array_equal(np.asarray(u), np.asarray(v)):
                        return False
                elif u != v:
                    return False
        return True

    RING = os.environ.get("LIVE_RING", "1") != "0"

    def cells(self, cells):
        """the chunks laid out: the wanted ones and, as context only, the ring round them. The stage tests a pole, a sign or
        a guardrail against the ground laid out where it stands (its occupied, surfaces and sidewalks trees); a pole just
        outside the wanted chunks, on ground not laid out, would pass where the bake's fails, and the cable span from it
        into a wanted chunk would be one the bake does not have (seen at 28,7: a pole on JS Addo Street's carriageway).
        A span is at most 38 m, a billboard's test reaches 3.5 m, so the next chunk round is enough. The ring's chunks
        are laid out as ground only (context_only) and not sent (start keeps only the wanted)."""
        want = self.want_cells
        ring = {(i + di, j + dj) for i, j in want for di in (-1, 0, 1) for dj in (-1, 0, 1)} if self.RING else want
        return [c for c in cells if c in want or c in ring]

    def context_only(self, cell) -> bool:
        """a ring chunk: laid out as far as its ground (the hook in _tiles stops it there; nothing else of it is read)"""
        return cell not in self.want_cells

    STRIP = 60.0             # m of a ring chunk laid out along the wanted ones (a pole one 38 m step out, a 3.5 m test)

    def strip(self, cell, rect):
        """the part of a ring chunk within STRIP of the wanted chunks, as a box (its ground there is the same as the whole
        chunk's: what is laid out within a box reads only what reaches the box and its margin; the footway and surface
        pieces are cut at the box, which only the ground beyond the strip sees)"""
        from shapely.geometry import box
        C, D, R = self.CHUNK, self.DETAIL, self.STRIP
        cx0, cy0, cx1, cy1 = rect.bounds
        lo, hi = [], []
        for i, j in self.want_cells:
            x0, y0 = D[0] + i * C - R, D[1] + j * C - R
            x1, y1 = x0 + C + 2 * R, y0 + C + 2 * R
            a, b, c, d = max(x0, cx0), max(y0, cy0), min(x1, cx1), min(y1, cy1)
            if a < c and b < d:
                lo.append((a, b)); hi.append((c, d))
        if not lo:
            return rect
        return box(min(p[0] for p in lo), min(p[1] for p in lo), max(p[0] for p in hi), max(p[1] for p in hi))

    # ------------------------------------------------------------------------------------------- runs
    def start(self, city: dict, bridges: list | None, cells: set, w: "Window") -> Job:
        """the stage on the window's roads, for the chunks `cells`, in a child process (the stage changes module state
        as it runs, and a newer edit may stop it)"""
        t = time.time()
        self._write_window(w)
        self.write_edits(city, bridges)
        r, w = os.pipe()
        pid = os.fork()
        if pid == 0:
            code = 1
            try:
                os.close(r)
                self.want_cells = set(cells)
                self.roads.LIVE = self
                if os.environ.get("LIVE_PROF"):
                    import cProfile
                    cProfile.runctx("self.roads.run()", globals(), {"self": self}, os.environ["LIVE_PROF"])
                else:
                    self.roads.run()
                with open(self.stage / "roads.pkl", "rb") as f:
                    R = pickle.load(f)
                res = {"chunks": {k: v for k, v in R["chunks"].items() if k in self.want_cells}, "stats": R.get("stats"),
                       "own": self.own}
                with open(self.root / "result.tmp", "wb") as f:
                    pickle.dump(res, f, protocol=pickle.HIGHEST_PROTOCOL)
                os.rename(self.root / "result.tmp", self.root / "result.pkl")
                code = 0
            except BaseException:  # noqa: BLE001
                import traceback
                traceback.print_exc()
            finally:
                try:
                    os.write(w, b"1")
                finally:
                    os._exit(code)
        os.close(w)
        return Job(pid, r, set(cells), w, t)

    def finish(self, job: Job) -> dict:
        os.close(job.fd)
        _, status = os.waitpid(job.pid, 0)
        if status:
            raise RuntimeError(f"the roads stage failed round the edit (status {status}; the server's log has why)")
        with open(self.root / "result.pkl", "rb") as f:
            res = pickle.load(f)
        (self.root / "result.pkl").unlink()
        res["s"] = time.time() - job.t
        return res

    @staticmethod
    def kill(job: Job) -> None:
        try:
            os.kill(job.pid, 9)
        except ProcessLookupError:
            pass
        try:
            os.close(job.fd)
        except OSError:
            pass
        os.waitpid(job.pid, 0)


def quick_catmull(full, DETAIL, RES):
    """cuts.catmull with one point done in plain floats (see Live._quick); any other call goes to `full`"""
    import math
    x0, y1 = DETAIL[0], DETAIL[3]

    def catmull(dtm, x, y):
        if type(x) is not np.ndarray or x.shape != (1,) or type(y) is not np.ndarray or y.shape != (1,):
            return full(dtm, x, y)
        h, w = dtm.shape
        fx = (float(x[0]) - x0) / RES - 0.5
        fy = (y1 - float(y[0])) / RES - 0.5
        ix, iy = float(math.floor(fx)), float(math.floor(fy))
        tx, ty = fx - ix, fy - iy
        t2, t3 = tx * tx, tx * tx * tx
        wx = (0.5 * (-t3 + 2 * t2 - tx), 0.5 * (3 * t3 - 5 * t2 + 2), 0.5 * (-3 * t3 + 4 * t2 + tx), 0.5 * (t3 - t2))
        t2, t3 = ty * ty, ty * ty * ty
        wy = (0.5 * (-t3 + 2 * t2 - ty), 0.5 * (3 * t3 - 5 * t2 + 2), 0.5 * (-3 * t3 + 4 * t2 + ty), 0.5 * (t3 - t2))
        i, j = int(ix), int(iy)
        cs = [min(max(i - 1 + a, 0), w - 1) for a in range(4)]
        acc = 0.0
        for b in range(4):
            r = min(max(j - 1 + b, 0), h - 1)
            row = 0.0
            for a in range(4):
                row += float(dtm[r, cs[a]]) * wx[a]
            acc += row * wy[b]
        return np.array([acc])
    catmull._quick = True
    return catmull


def quick_check(full, dtm, n: int, seed: int = 1) -> int:
    """how many of n points (over the heightmap and past its edges, on its posts and between) quick_catmull gives a
    different double for than `full` (cuts.catmull)"""
    from accra_pipeline import cuts
    q = quick_catmull(full, cuts.DETAIL, cuts.DTM_RES)
    rng = np.random.default_rng(seed)
    D, R = cuts.DETAIL, cuts.DTM_RES
    xs = rng.uniform(D[0] - 500, D[2] + 500, n)
    ys = rng.uniform(D[1] - 500, D[3] + 500, n)
    k = n // 4                                  # a quarter on the posts themselves
    xs[:k] = D[0] + (np.round((xs[:k] - D[0]) / R - 0.5) + 0.5) * R
    ys[:k] = D[3] - (np.round((D[3] - ys[:k]) / R - 0.5) + 0.5) * R
    bad = 0
    for x, y in zip(xs, ys):
        a = full(dtm, np.array([x]), np.array([y]))
        b = q(dtm, np.array([x]), np.array([y]))
        bad += a.shape != b.shape or a.dtype != b.dtype or a.tobytes() != b.tobytes()
    return bad


class Window:
    """what the stage reads round an edit: the roads (a mask over OSM's), the cells of Live.GRID metres round them (the
    points, areas and buildings in them go too), and the hand-laid sites taken whole"""

    def __init__(self, roads: np.ndarray, occ: np.ndarray, S: np.ndarray, took: list, live: Live):
        self.roads, self.occ, self.S, self.took, self.live = roads, occ, S, took, live
        osm = live.city["osm"]["roads"]
        self.ids = {int(osm[i][0]) for i in np.flatnonzero(roads)}
        self.n = None

    def holds(self, pts) -> bool:
        """whether any of these points lies in the window"""
        if not len(pts):
            return False
        p = np.asarray(pts, np.float64)
        return bool(self.live._any(self.S, np.c_[p, p]).any())

    def bounds(self) -> tuple:
        ii, jj = np.nonzero(self.occ)
        G, g0 = self.live.GRID, self.live.g0
        return (float(g0[0] + ii.min() * G), float(g0[1] + jj.min() * G), float(g0[0] + (ii.max() + 1) * G), float(g0[1] + (jj.max() + 1) * G))

    def area_km2(self) -> float:
        return float(self.occ.sum()) * (self.live.GRID / 1000.0) ** 2
