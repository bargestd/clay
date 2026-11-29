"""The local rebuild's steps that run inside a run root (tools/rebuild/rebuild.py starts them with the run root's
python, from its pipeline folder, with ACCRA_MEMO set). Not for use on their own.

  stages.py roads RUN       the roads stage, whole (its per-chunk part from the cache: accra_pipeline/memo.py). At the
                            point where traffic.py's capture() stops it (cuts.write), the process forks: the copy
                            waits for RUN/.go-traffic (written once the walls are rebuilt) and then runs the traffic
                            stage on the ways as they were at that point, as capture() would have got them, instead of
                            running the roads stage a second time (88 s). It writes RUN/traffic.log and
                            RUN/.traffic-done ("ok" or the error).
  stages.py pack RUN KIND BASE_DATA BASE_STAGE
                            KIND roads: the road packs (and the building packs when clear.pkl differs from
                            BASE_STAGE's); KIND walls: the wall packs. Written into RUN/stage/v1, only the files that
                            differ from BASE_DATA's kept, with RUN/stage/v1/manifest.json: BASE_DATA's with those
                            packs' entries and totals as they now are. Last line on stdout: `pack {json}`.
"""
from __future__ import annotations

import json
import os
import pickle
import sys
import time
import traceback
from pathlib import Path

sys.path.insert(0, os.getcwd())


class _Checkpoint(Exception):
    pass


def roads_step(run: Path) -> None:
    from accra_pipeline import cuts, roads, traffic
    got: dict = {}
    solve, build, write = roads.solve_elevations, cuts.build, cuts.write
    forked = []

    def solve_(ways, *a, **k):
        r = solve(ways, *a, **k)
        got.update(ways=ways, elev=r[0], rings=r[1], ring_z=dict(r[3]))
        return r

    def build_(ways, *a, **k):
        r = build(ways, *a, **k)
        got["cut"] = r
        return r

    def write_(*a, **k):
        if not forked:
            forked.append(1)
            sys.stdout.flush(); sys.stderr.flush()
            pid = os.fork()
            if pid == 0:
                raise _Checkpoint
            (run / ".traffic.pid").write_text(f"{pid}\n")
        return write(*a, **k)

    roads.solve_elevations, cuts.build, cuts.write = solve_, build_, write_
    try:
        roads.run()
    except _Checkpoint:
        # the copy: as traffic.capture() leaves the modules once its stop has gone up through roads.run()
        roads.solve_elevations, cuts.build, cuts.write = solve, build, write
        log = os.open(run / "traffic.log", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o644)
        os.dup2(log, 1); os.dup2(log, 2)
        null = os.open(os.devnull, os.O_RDONLY)
        os.dup2(null, 0)
        sys.stdout = os.fdopen(1, "w", buffering=1); sys.stderr = os.fdopen(2, "w", buffering=1)
        status = "ok"
        try:
            if "cut" not in got:
                raise RuntimeError("the roads stage reached cuts.write before its cuttings were built")
            go, t0 = run / ".go-traffic", time.time()
            while not go.exists():
                if time.time() - t0 > 4 * 3600:
                    raise RuntimeError("no word to go on after 4 hours")
                time.sleep(0.5)
            t1 = time.time()
            traffic.capture = lambda: got
            traffic.run()
            print(f"traffic (from the roads stage's own ways) done in {time.time() - t1:.0f} s", file=sys.stderr)
        except BaseException:
            status = traceback.format_exc()
            print(status, file=sys.stderr)
        (run / ".traffic-done").write_text(status)
        sys.stdout.flush(); sys.stderr.flush()
        os._exit(0)
    roads.solve_elevations, cuts.build, cuts.write = solve, build, write
    if not forked:
        raise RuntimeError("the roads stage never reached cuts.write: no lane graph can follow")


def pack_step(run: Path, kind: str, base_data: Path, base_stage: Path) -> None:
    import accra_pipeline.pack as pack
    from accra_pipeline import clearance
    from accra_pipeline.fetch import CACHE
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "editor"))
    from bakepacks import building_chunks  # noqa: E402  (tools/editor/bakepacks.py)
    t0 = time.time()
    stage = CACHE / "stage"
    out = run / "stage" / "v1"
    work = run / "stage" / f"work-{kind}"
    import shutil
    shutil.rmtree(work, ignore_errors=True)
    (work / "packs").mkdir(parents=True)
    (out / "packs").mkdir(parents=True, exist_ok=True)
    mpath = out / "manifest.json" if (out / "manifest.json").exists() else base_data / "manifest.json"
    manifest = json.loads(mpath.read_text())
    live = manifest["packs"]
    pack.OUT = work
    keys = []                               # (manifest key, bytes key) of the files this step writes
    if kind == "roads":
        with open(stage / "roads.pkl", "rb") as f:
            R = pickle.load(f)["chunks"]
        if (stage / "clear.pkl").read_bytes() != (base_stage / "clear.pkl").read_bytes():
            # (buildings dropped or cut back for a road: the building packs as a whole run writes them)
            bsrc = stage / "buildings_t.pkl"
            with open(bsrc if bsrc.exists() else stage / "buildings_h.pkl", "rb") as f:
                B = clearance.apply(pickle.load(f)["buildings"])
            made, _ = pack.write_packs(B, R)
            keys = [("file", "bytes"), ("roads", "roadBytes")]
            print(f"  clear.pkl differs from the base's: building packs written too", file=sys.stderr)
        else:
            made, _ = pack.write_packs([], R, building_chunks(base_data, live))
            keys = [("roads", "roadBytes")]
    else:
        with open(stage / "walls.pkl", "rb") as f:
            W = pickle.load(f)
        made = [{"i": p["i"], "j": p["j"]} for p in live]
        pack.write_walls(W, made)
        keys = [("walls", "wallBytes")]
    new = {(p["i"], p["j"]): p for p in made}
    have = {(p["i"], p["j"]) for p in live}
    changed, outside = [], []
    for k, p in sorted(new.items()):
        if k not in have and any(fk in p for fk, _ in keys if fk != "file"):
            outside.append(list(k))
    for p in live:
        q = new.get((p["i"], p["j"]), {})
        for fk, bk in keys:
            if fk in q:
                src = work / q[fk]
                dst = base_data / q[fk]
                if p.get(fk) == q[fk] and dst.exists() and dst.read_bytes() == src.read_bytes():
                    continue
                os.replace(src, out / q[fk])
                p[fk], p[bk] = q[fk], q[bk]
                if fk == "file":
                    p["buildings"], p["chunks"] = q["buildings"], q["chunks"]
            elif fk in p and fk != "file":
                del p[fk]
                p.pop(bk, None)
            else:
                continue
            changed.append(q.get(fk, p.get(fk)) or f"{fk}:{p['i']}_{p['j']}")
    shutil.rmtree(work, ignore_errors=True)
    for fk, bk in keys:
        tot = {"file": "packs", "roads": "roadPacks", "walls": "wallPacks"}[fk]
        manifest["bytes"][tot] = sum(p.get(bk, 0) for p in live)
    tmp = out / "manifest.json.tmp"
    tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    os.replace(tmp, out / "manifest.json")
    dt = time.time() - t0
    print(f"  {kind} packs: {len(changed)} files differ from the base in {dt:.1f} s"
          + (f"; packs with no building pack, left for a whole run: {outside}" if outside else ""), file=sys.stderr)
    print("pack " + json.dumps({"kind": kind, "changed": sorted(changed), "outside": outside, "seconds": round(dt, 1)}), flush=True)


if __name__ == "__main__":
    what, run = sys.argv[1], Path(sys.argv[2])
    if what == "roads":
        roads_step(run)
    elif what == "pack":
        pack_step(run, sys.argv[3], Path(sys.argv[4]), Path(sys.argv[5]))
    else:
        raise SystemExit(__doc__)
