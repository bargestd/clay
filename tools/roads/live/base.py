"""The live road preview's baseline: the chunks the live road packs were made from (the tree's cache/stage/roads.pkl,
which every bake writes before it swaps the packs), one file per chunk under pipeline/cache/live/base, so a preview
reads the few it compares with in milliseconds rather than the whole 134 MB. Split again (in a child process: the
whole file takes ~650 MB to hold) whenever roads.pkl changes.
"""
from __future__ import annotations

import os
import pickle
import shutil
import sys
import time
from collections import OrderedDict
from pathlib import Path


class Base:
    KEEP = 96                  # chunks held in memory (a few previews' worth)

    def __init__(self, roads_pkl: Path, folder: Path):
        self.src, self.dir = roads_pkl, folder
        self.held: OrderedDict = OrderedDict()

    def stamp(self) -> str:
        s = self.src.stat()
        return f"{s.st_size}:{s.st_mtime_ns}"

    def fresh(self) -> bool:
        """split again if roads.pkl changed; True when it was"""
        st = self.stamp()
        try:
            if (self.dir / "stamp").read_text() == st:
                return False
        except OSError:
            pass
        t = time.time()
        tmp = self.dir.with_name(self.dir.name + ".tmp")
        shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir(parents=True)
        pid = os.fork()
        if pid == 0:
            code = 1
            try:
                with open(self.src, "rb") as f:
                    R = pickle.load(f)
                for (ci, cj), c in R["chunks"].items():
                    with open(tmp / f"{ci}_{cj}.pkl", "wb") as f:
                        pickle.dump(c, f, protocol=pickle.HIGHEST_PROTOCOL)
                (tmp / "stamp").write_text(st)
                code = 0
            except BaseException:  # noqa: BLE001
                import traceback
                traceback.print_exc()
            finally:
                os._exit(code)
        _, status = os.waitpid(pid, 0)
        if status:
            raise RuntimeError(f"the baseline chunks could not be split from {self.src} (status {status})")
        shutil.rmtree(self.dir, ignore_errors=True)
        tmp.rename(self.dir)
        self.held.clear()
        print(f"live: baseline chunks split from roads.pkl in {time.time() - t:.1f} s", file=sys.stderr, flush=True)
        return True

    def get(self, cell: tuple[int, int]) -> dict | None:
        """a chunk as the live packs have it (None: no roads there)"""
        if cell in self.held:
            self.held.move_to_end(cell)
            return self.held[cell]
        try:
            with open(self.dir / f"{cell[0]}_{cell[1]}.pkl", "rb") as f:
                c = pickle.load(f)
        except FileNotFoundError:
            c = None
        self.held[cell] = c
        while len(self.held) > self.KEEP:
            self.held.popitem(last=False)
        return c
