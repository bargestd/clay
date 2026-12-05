"""The live road preview's server: the real roads stage on the roads round each edit, while the editor is open, so an
edit shows as the bake will lay it before it is saved (Kobina, 4 Dec 2026: "why can't I preview the road edit before
saving"). The dev server starts it (tools/vite.roadlive.ts) and talks to it in JSON lines:

  in:   {"id": n, "city": <city-edits doc as the page has it>, "bridges": [<the bridges drawn in the editor, as the page
        has them>], "baked": <ways-baked.json as the live packs have it, while a bake runs (the dev server holds it
        back from the page then: tools/vite.world.ts); absent, the file>}
  out:  {"event": "state", "state": "starting" | "ready" | "pairs", "note": ...}
        {"id": n, "partial": true, "chunks": {"ci,cj": "<run>/packs/r_pi_pj.bin"}}   (one area done; more to come)
        {"id": n, "ok": true, "chunks": {...every chunk the edits change...}, "areas": k, "s": ...}
        {"id": n, "superseded": true}       (a newer edit came first)
        {"id": n, "ok": false, "error": "..."}

What it does with an edit document: the rows that differ from what the live packs hold (areas.py: as the bake decides
it), each row's area, the areas near one another taken together; for each, the chunks it covers (REACH round it), the
roads stage run on a window round them (core.py), each chunk put in the live chunk's order and compared with it
(diff.py), and those that differ written as road packs (pipeline pack.py, as the bake writes them) under
pipeline/cache/live/out, which the dev server serves. An area's result is kept under its edits, so an edit elsewhere
does not lay it out again.

    python tools/roads/live/serve.py           (by the dev server; its log: pipeline/cache/live/serve.log)
"""
from __future__ import annotations

import hashlib
import json
import os
import selectors
import shutil
import subprocess
import sys
import time
from collections import OrderedDict
from pathlib import Path

# (the answers go to the dev server on the real stdout; anything else written there, by the stage or a library, goes
# to the log instead)
_OUT = os.fdopen(os.dup(1), "w", buffering=1)
os.dup2(2, 1)
sys.stdout = sys.stderr

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import root as rootmod  # noqa: E402
from areas import area, changed, edited_ways, stable  # noqa: E402
from base import Base  # noqa: E402
from diff import in_base_order, same_chunk  # noqa: E402

TREE = HERE.parents[2]
LIVE = TREE / "pipeline" / "cache" / "live"
ROOT, CROOT, OUT = LIVE / "root", LIVE / "croot", LIVE / "out"
V1 = TREE / "public" / "data" / "v1"
TSTAGE = TREE / "pipeline" / "cache" / "stage"
REACH = 80.0           # m round what an edit moves: the chunks the preview lays out again
MERGE = 600.0          # m: areas nearer than this are laid out together
CTX = 300.0            # m round the chunks: the window the stage reads (and the whole of each road in it)
KEEP_RUNS = 64         # result folders kept
RESTART = 75           # exit code: the dev server starts the server again (the pipeline changed under it)
IDLE = 1200.0          # s with no edit and nothing running: the server goes (it holds about 1.2 GB) and the dev server
# starts it again with the next edit (about 5 s)
BUSY = 76              # exit code: another dev server's preview server holds the lock (one a machine: they would share
# the root, and each holds 1.2 GB) and is laying an edit out
HANDOVER = 10.0        # s another dev server's ask stands: the server, idle within it, goes (exit 75) and the asker has it
_asked = 0.0           # (when another dev server last asked for the preview: SIGUSR1)


def say(**m) -> None:
    _OUT.write(json.dumps(m, separators=(",", ":")) + "\n")
    _OUT.flush()


def log(*a) -> None:
    print(time.strftime("%H:%M:%S"), *a, file=sys.stderr, flush=True)


def stamp(p: Path) -> str:
    s = p.stat()
    return f"{s.st_size}:{s.st_mtime_ns}"


class Server:
    def __init__(self):
        LIVE.mkdir(parents=True, exist_ok=True)
        OUT.mkdir(exist_ok=True)
        say(event="state", state="starting", note="the live road preview is starting")
        t = time.time()
        if rootmod.stale(ROOT):
            log("making the live root")
            rootmod.make(ROOT)
        from core import Live
        self.live = Live(ROOT, TREE)
        self.live.load()
        self.base = Base(TSTAGE / "roads.pkl", LIVE / "base")
        self.base.fresh()
        self.city_stamp = (stamp(TSTAGE / "osm.pkl"), stamp(TSTAGE / "buildings.pkl"), (ROOT / "package.hash").read_text())
        self.baked_stamp = None
        self.baked: dict = {}
        self.cache: OrderedDict = OrderedDict()
        self.capturing: subprocess.Popen | None = None
        self.capture_key = None
        self._baked()
        self._pairs(wait=True)
        self.job = None           # (core.Job, the area being laid out)
        self.req = None           # the newest request, being answered
        self.areas: list = []     # its areas
        self.sent: set = set()    # those already sent in part
        self.t_req = 0.0
        self.runs = 0
        log(f"ready in {time.time() - t:.1f} s")
        say(event="state", state="ready")

    # -------------------------------------------------------------------------------------- what the live packs hold
    def _baked(self) -> bool:
        st = stamp(V1 / "ways-baked.json")
        if st == self.baked_stamp:
            return False
        self.baked = json.loads((V1 / "ways-baked.json").read_text())
        self.baked_stamp = st
        return True

    def _fresh(self) -> None:
        """after a bake: the baseline split again, what is baked read again, the kept results dropped, the pairs taken
        again (in the background: the old ones meanwhile); after a change to the pipeline or its inputs: a restart"""
        if (stamp(TSTAGE / "osm.pkl"), stamp(TSTAGE / "buildings.pkl")) != self.city_stamp[:2] or rootmod.stale(ROOT):
            log("the pipeline or the city's inputs changed: restarting")
            say(event="state", state="restarting")
            sys.exit(RESTART)
        a = self.base.fresh()
        b = self._baked()
        if a or b:
            self.cache.clear()
            self._pairs(wait=False)

    # -------------------------------------------------------------------------------------- the classifier's pairs
    def _pairs_key(self) -> str:
        h = hashlib.blake2b(digest_size=12)
        for v in (*self.city_stamp, stable({k: self.baked.get(k) for k in ("roads", "nodes", "signals", "baked", "bridges")})):
            h.update(str(v).encode())
        return h.hexdigest()

    def _pairs(self, wait: bool) -> None:
        key = self._pairs_key()
        f = LIVE / f"pairs-{key}.pkl"
        if f.exists():
            if self.live.pairs is None or self.capture_key != key:
                import pickle
                with open(f, "rb") as fh:
                    self.live.pairs = tuple(pickle.load(fh))
                self.capture_key = key
                log(f"training pairs {key}: {len(self.live.pairs[0])}")
                for old in LIVE.glob("pairs-*.pkl"):
                    if old != f:
                        old.unlink(missing_ok=True)
            return
        if self.capturing and self.capturing.poll() is None:
            if getattr(self.capturing, "key", None) == key:
                if wait:
                    self.capturing.wait()
                    self._pairs(wait)
                return
            self.capturing.kill()
            self.capturing.wait()
        t = time.time()
        if rootmod.stale(CROOT):
            rootmod.make(CROOT)
        st = CROOT / "pipeline" / "cache" / "stage"
        for name in ("osm.pkl", "buildings.pkl"):
            (st / name).unlink(missing_ok=True)
            subprocess.run(["cp", "-c", str(TSTAGE / name), str(st / name)], check=True)
        doc = {"v": 1, "roads": self.baked.get("roads", []), "nodes": self.baked.get("nodes", []),
               "signals": self.baked.get("signals", []), "surfaces": [{"way": w, "surface": s} for w, s in self.baked.get("baked", [])]}
        (CROOT / "public" / "edits" / "city-edits.json").write_text(json.dumps(doc))
        shutil.copyfile(TREE / "public" / "edits" / "world.json", CROOT / "public" / "edits" / "world.json")
        say(event="state", state="pairs", note="the live road preview is taking the city's training pairs (about a minute)")
        log("taking the city's training pairs")
        p = subprocess.Popen([str(TREE / "pipeline" / ".venv" / "bin" / "python"), str(HERE / "capture.py"), str(CROOT), str(f)],
                             stdout=sys.stderr, stderr=sys.stderr, cwd=str(CROOT / "pipeline"))
        p.key = key   # type: ignore[attr-defined]
        p.t = t       # type: ignore[attr-defined]
        self.capturing = p
        if wait:
            if p.wait() != 0:
                raise RuntimeError("the city's training pairs could not be taken (the log has why)")
            log(f"training pairs taken in {time.time() - t:.0f} s")
            self._pairs(wait)

    def _capture_done(self) -> None:
        p = self.capturing
        if p and p.poll() is not None:
            self.capturing = None
            if p.returncode == 0:
                log(f"training pairs taken in {time.time() - p.t:.0f} s")   # type: ignore[attr-defined]
                self._pairs(wait=False)
                self.cache.clear()
                say(event="state", state="ready")
            else:
                log("the training pairs could not be taken: the old ones stay")

    # -------------------------------------------------------------------------------------- an edit document
    def plan(self, city: dict, bridges: list | None, baked: dict | None = None) -> list[dict]:
        """the areas to lay out: their chunks, window and key"""
        P, C, D = self.live.places, self.live.CHUNK, self.live.DETAIL
        rows = changed(city, bridges, baked or self.baked)
        items = []
        for kind, r in rows:
            pts = area(kind, r, P)
            if not pts:
                log(f"  no place for a changed {kind}: {stable(r)[:120]}")
                continue
            xs, ys = [p[0] for p in pts], [p[1] for p in pts]
            items.append({"kind": kind, "row": r, "key": f"{kind}:{stable(r)}", "pts": pts, "edited": edited_ways(kind, r, P),
                          "box": (min(xs) - REACH, min(ys) - REACH, max(xs) + REACH, max(ys) + REACH),
                          "way": int(r["way"]) if isinstance(r.get("way"), (int, float)) else None})
        # (areas nearer than MERGE as one)
        groups: list[dict] = []
        for it in items:
            b = it["box"]
            g = {"box": b, "items": [it]}
            merged = True
            while merged:
                merged = False
                for o in groups:
                    ob = o["box"]
                    if ob[0] - MERGE <= g["box"][2] and g["box"][0] <= ob[2] + MERGE and ob[1] - MERGE <= g["box"][3] and g["box"][1] <= ob[3] + MERGE:
                        groups.remove(o)
                        gb = g["box"]
                        g = {"box": (min(gb[0], ob[0]), min(gb[1], ob[1]), max(gb[2], ob[2]), max(gb[3], ob[3])), "items": o["items"] + g["items"]}
                        merged = True
                        break
            groups.append(g)
        out = []
        for g in groups:
            cells = set()
            for it in g["items"]:
                x0, y0, x1, y1 = it["box"]
                for ci in range(int((x0 - D[0]) // C), int((x1 - D[0]) // C) + 1):
                    for cj in range(int((y0 - D[1]) // C), int((y1 - D[1]) // C) + 1):
                        cells.add((ci, cj))
            b = self.live.cells_box(cells)
            w = self.live.window((b[0] - CTX, b[1] - CTX, b[2] + CTX, b[3] + CTX))
            mine = sorted({it["key"] for it in items if (it["way"] is not None and it["way"] in w.ids) or w.holds(it["pts"])})
            key = hashlib.blake2b(stable([sorted(cells), self.live.MODE, [round(v, 3) for v in w.bounds()], mine, self.capture_key,
                                          self.base.stamp()]).encode(), digest_size=16).hexdigest()
            edited = set().union(*(it["edited"] for it in g["items"]))
            out.append({"cells": cells, "w": w, "sites": w.took, "key": key, "n": len(g["items"]), "edited": edited})
        return out

    @staticmethod
    def _sig(pairs: dict) -> str:
        """the edited roads' training pairs, as a key"""
        import pickle
        return hashlib.blake2b(pickle.dumps(sorted(pairs.items()), protocol=4), digest_size=12).hexdigest()

    def _pairs_now(self) -> dict:
        """the edited roads' training pairs as the request's areas made them (the ones laid out so far)"""
        g: dict = {}
        for a in self.areas:
            hit = self.cache.get(a["key"])
            if hit is not None:
                g.update(hit["own"])
        return g

    def request(self, m: dict) -> None:
        """a new edit document: the one being answered gives way to it (its run is kept if the new one needs it)"""
        if self.req is not None:
            say(id=self.req["id"], superseded=True)
        self._fresh()
        try:
            todo = self.plan(m.get("city") or {}, m.get("bridges"), m.get("baked"))
        except Exception as e:  # noqa: BLE001
            import traceback
            traceback.print_exc()
            say(id=m.get("id"), ok=False, error=f"{type(e).__name__}: {e}")
            self.req = None
            return
        self.req, self.areas, self.sent, self.t_req = m, todo, set(), time.time()
        log(f"edit document {m.get('id')}: {len(todo)} areas, {sum(len(a['cells']) for a in todo)} chunks"
            + "".join(f"\n    {sorted(a['cells'])} window {[round(v) for v in a['w'].bounds()]} ({a['w'].area_km2():.1f} km2) "
                      f"sites {a['sites']}" for a in todo))
        if self.job is not None and self.job[1]["key"] not in {a["key"] for a in todo}:
            log("  stopping the run it no longer needs")
            self.live.kill(self.job[0])
            self.job = None
        self.step()

    def step(self) -> None:
        """the next thing for the request: a run started, or the answer. An area is laid out (again) when it has no
        kept result, or its result was trained on other pairs than the edited roads' as they now are (an edit in
        another area moved the classifier)."""
        while self.req is not None and self.job is None:
            pairs = self._pairs_now()
            sig = self._sig(pairs)
            todo = [a for a in self.areas if a["key"] not in self.cache]
            todo = todo or [a for a in self.areas if self.cache[a["key"]]["sig"] != sig]
            # (each area as soon as it is right, while others are laid out again; not before every area has run once,
            # when the pairs are not known yet)
            known = all(a["key"] in self.cache for a in self.areas)
            for a in self.areas if known else []:
                hit = self.cache.get(a["key"])
                if hit is not None and hit["sig"] == sig and a["key"] not in self.sent:
                    self.sent.add(a["key"])
                    if todo:
                        say(id=self.req["id"], partial=True, chunks=hit["chunks"])
            if not todo:
                done: dict = {}
                for a in self.areas:
                    self.cache.move_to_end(a["key"])
                    done.update(self.cache[a["key"]]["chunks"])
                s = time.time() - self.t_req
                moved = sig != self._sig({})
                say(id=self.req["id"], ok=True, chunks=done, areas=len(self.areas), s=round(s, 2), classifier=moved)
                log(f"  answered {self.req['id']} in {s:.1f} s: {len(done)} chunks changed"
                    + (" (the edits move the surface classifier: roads elsewhere change on Save)" if moved else ""))
                self.req = None
                return
            a = todo[0]
            self.live.other = {k: v for k, v in pairs.items() if k not in a["edited"]}
            self.live.edited_ways = a["edited"]
            self.job = (self.live.start(self.req.get("city") or {}, self.req.get("bridges"), a["cells"], a["w"]), a)
            return

    def finished(self) -> None:
        job, a = self.job
        self.job = None
        try:
            res = self.live.finish(job)
            t = time.time()
            R = res["chunks"]
            ch: dict = {}
            for cell in sorted(a["cells"]):
                base = self.base.get(cell)
                got = R.get(cell)
                if got is None:
                    got = {k: [] for k in (base or {})}
                o = in_base_order(got, base)
                if not same_chunk(o, base):
                    ch[cell] = o
            out = {}
            if ch:
                self.runs += 1
                run = f"{int(time.time() * 1000):x}{self.runs:03d}"
                d = OUT / run
                d.mkdir(parents=True)
                pack, cpp = self.live.pack, self.live.pack.CHUNKS_PER_PACK
                pack.OUT = d
                pack.write_packs([], ch, set(ch))
                if os.environ.get("LIVE_KEEP"):     # (the chunk records too, for test.py --exact)
                    import pickle
                    with open(d / "chunks.pkl", "wb") as f:
                        pickle.dump(ch, f, protocol=pickle.HIGHEST_PROTOCOL)
                for (ci, cj) in ch:
                    out[f"{ci},{cj}"] = f"{run}/packs/r_{ci // cpp}_{cj // cpp}.bin"
                self._prune()
            log(f"  area {sorted(a['cells'])}: stage {res['s']:.1f} s, compare and packs {time.time() - t:.2f} s, "
                f"{len(ch)} of {len(a['cells'])} chunks changed")
            own = res.get("own") or {}
            used = {k: v for k, v in self.live.other.items()}
            used.update(own)
            self.cache[a["key"]] = {"chunks": out, "own": own, "sig": self._sig(used)}
            if own:
                log(f"  its edits change the training pairs of {len(own)} roads")
            while len(self.cache) > 64:
                self.cache.popitem(last=False)
        except Exception as e:  # noqa: BLE001
            import traceback
            traceback.print_exc()
            if self.req is not None:
                say(id=self.req["id"], ok=False, error=f"{type(e).__name__}: {e}")
                self.req = None
            return
        if self.req is not None:
            self.step()

    def _prune(self) -> None:
        keep = {p.split("/")[0] for v in self.cache.values() for p in v["chunks"].values()}
        runs = sorted((p for p in OUT.iterdir() if p.is_dir()), key=lambda p: p.name)
        for p in runs[:-KEEP_RUNS]:
            if p.name not in keep:
                shutil.rmtree(p, ignore_errors=True)

    # -------------------------------------------------------------------------------------- the loop
    def loop(self) -> None:
        sel = selectors.DefaultSelector()
        os.set_blocking(0, False)
        sel.register(0, selectors.EVENT_READ, "in")
        buf = b""
        reg = None                 # (the run whose pipe is registered, its fd)
        quiet = time.time()
        while True:
            if self.job or self.req is not None or self.capturing:
                quiet = time.time()
            elif time.time() - _asked < HANDOVER:
                log("another dev server asked for the live preview: handing it over (the next edit here asks for it back)")
                sys.exit(RESTART)
            elif time.time() - quiet > IDLE:
                log(f"no edits for {IDLE / 60:.0f} minutes: stopping (the next edit starts it again)")
                sys.exit(RESTART)
            cur = self.job[0] if self.job else None
            if reg is not None and reg[0] is not cur:
                try:
                    sel.unregister(reg[1])
                except (KeyError, ValueError, OSError):
                    pass
                reg = None
            if cur is not None and reg is None:
                sel.register(cur.fd, selectors.EVENT_READ, "job")
                reg = (cur, cur.fd)
            for k, _ in sel.select(timeout=2.0):
                if k.data == "in":
                    try:
                        data = os.read(0, 1 << 20)
                    except BlockingIOError:
                        continue
                    if not data:
                        log("the dev server went: stopping")
                        if self.job:
                            self.live.kill(self.job[0])
                        if self.capturing:
                            self.capturing.kill()
                        return
                    buf += data
                    last = None
                    while b"\n" in buf:
                        line, buf = buf.split(b"\n", 1)
                        if line.strip():
                            try:
                                last = json.loads(line)
                            except ValueError:
                                log("a line that is not JSON:", line[:200])
                    if last is not None:           # (only the newest edit document counts)
                        self.request(last)
                elif k.data == "job" and reg is not None and self.job is not None and self.job[0] is reg[0]:
                    sel.unregister(reg[1])
                    reg = None
                    self.finished()
            self._capture_done()


def hold() -> object:
    """the machine's one preview server: a lock on pipeline/cache/live/serve.lock for as long as this process lives (the
    dev servers of several sessions merge the project config, so each has the endpoint; the first to need it has it,
    the others ask it to go: one that is idle hands over within HANDOVER, one laying an edit out keeps it and the asker
    is told whose it is)"""
    import fcntl
    import re
    import signal

    def asked(*_):
        global _asked
        _asked = time.time()
    signal.signal(signal.SIGUSR1, asked)
    LIVE.mkdir(parents=True, exist_ok=True)
    f = open(LIVE / "serve.lock", "a+")

    def take() -> bool:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return True
        except BlockingIOError:
            return False
    if not take():
        f.seek(0)
        who = f.read().strip() or "another process"
        m = re.search(r"pid (\d+)", who)
        if m:
            try:
                os.kill(int(m.group(1)), signal.SIGUSR1)
            except (ProcessLookupError, PermissionError):
                pass
        end, got = time.time() + HANDOVER, False
        while not got and time.time() < end:
            time.sleep(0.2)
            got = take()
        if not got:
            say(event="state", state="busy", note=f"the live road preview is in use by {who}, laying out an edit there; "
                                                   f"edit again in a moment (Save still bakes)")
            sys.exit(BUSY)
        log(f"the live preview handed over by {who}")
    f.seek(0)
    f.truncate()
    f.write(f"the dev server on {os.environ.get('ROADLIVE_WHO') or '?'} (pid {os.getpid()})")
    f.flush()
    return f


if __name__ == "__main__":
    _held = hold()
    try:
        Server().loop()
    except SystemExit:
        raise
    except BaseException as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        say(event="state", state="failed", note=f"{type(e).__name__}: {e}")
        sys.exit(1)
