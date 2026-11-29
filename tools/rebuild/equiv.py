#!/usr/bin/env python3
"""The local rebuild's equivalence test (docs/worklog/local-rebuild-session.md): one change made in two run roots, one
rebuilt whole (rebuild.py --full), one local (rebuild.py --local, from the cache), and every output compared byte for
byte; the local one's packs it did not write are the base's.

  python3 tools/rebuild/equiv.py run CASE --base RUN0 [--runs DIR] [--pkg DIR --edits-src DIR --sites-src DIR] [--only full|local]
  python3 tools/rebuild/equiv.py compare FULL_RUN LOCAL_RUN BASE_RUN [--runs DIR]

CASEs (real roads and sites; each one change):
  earthworks  Alajo's dig 6.6 -> 7.0 m (earthworks.py SITES, in the run root's copy of the package)
  road        a residential road (way 1501759978, -1192,-5400) widened 5.4 -> 7.5 m (city-edits.json)
  kerb        a painted kerb on the left side of way 448569177 (4852,-5374) (city-edits.json sides)
  wall        a median barrier laid by hand along 60 m of one of the roads stage's (world.json blocks walls.added)
  border      a road across a pack border (way 278303102 over x = 4000) widened to 7.5 m
  none        no change (the cache's whole hit path)
RUN0: a run root rebuilt whole from the same inputs (the base for --local and for the packs it leaves alone).
Exit status 1 when anything differs; the differences are listed and written to <local run>/equiv.json.
"""
from __future__ import annotations

import argparse
import json
import pickle

import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
try:
    import shapely  # noqa: F401  (the pickles compared hold shapely geometry)
except ImportError:
    import os
    venv = HERE.parents[1] / "pipeline" / ".venv" / "bin" / "python"
    os.execv(str(venv), [str(venv), __file__, *sys.argv[1:]])
sys.path.insert(0, str(HERE))
import rebuild  # noqa: E402

T = rebuild.T


def _road_edit(run: Path, edit: dict) -> None:
    p = run / "public" / "edits" / "city-edits.json"
    e = json.loads(p.read_text())
    e["roads"].append(edit)
    p.unlink()                                 # (a clone: write a new file, never through to the source)
    p.write_text(json.dumps(e, ensure_ascii=False, indent=1) + "\n")


def _earthworks(run: Path) -> None:
    p = run / "pipeline" / "accra_pipeline" / "earthworks.py"
    s = p.read_text()
    a = '"bump": 0.0, "dig": 6.6, "dig_flat": 30.0'
    assert s.count(a) == 1, "Alajo's dig not found as expected in earthworks.py"
    p.unlink()
    p.write_text(s.replace(a, '"bump": 0.0, "dig": 7.0, "dig_flat": 30.0'))


def _wall(run: Path, base: Path) -> None:
    sys.path.insert(0, str(T / "pipeline"))
    from shapely.geometry import LineString
    from shapely.ops import substring
    from accra_pipeline.frame import CHUNK, DETAIL
    with open(base / "pipeline" / "cache" / "stage" / "roads.pkl", "rb") as f:
        bars = pickle.load(f)["barriers"]
    # the first median barrier over 200 m long nearest (4800, 1400) (Tetteh Quarshie): its middle 60 m
    g, kind = min(((g, k) for g, k in bars if g.length > 200), key=lambda gk: gk[0].distance(LineString([(4800, 1400), (4801, 1400)])))
    mid = g.length / 2
    pc = substring(g, mid - 30, mid + 30)
    pts = [[round(x, 2), round(y, 2)] for x, y in pc.coords]
    ci, cj = int((pts[0][0] - DETAIL[0]) // CHUNK), int((pts[0][1] - DETAIL[1]) // CHUNK)
    p = run / "public" / "edits" / "world.json"
    w = json.loads(p.read_text())
    b = w.setdefault("blocks", {}).setdefault(f"{ci},{cj}", {})
    b.setdefault("walls", {}).setdefault("added", []).append(
        {"id": "wall_equiv_test", "pts": pts, "h": 0.8, "mat": 9, "name": "Median barrier (test)"})
    p.unlink()
    p.write_text(json.dumps(w, ensure_ascii=False, indent=1) + "\n")
    print(f"  wall: median barrier by hand in block {ci},{cj} from {pts[0]} to {pts[-1]}", flush=True)


CASES = {
    "earthworks": lambda run, base: _earthworks(run),
    "road": lambda run, base: _road_edit(run, {"way": 1501759978, "t0": 0, "t1": 1, "width": 7.5, "id": "road_equiv_road"}),
    "kerb": lambda run, base: _road_edit(run, {"way": 448569177, "t0": 0, "t1": 1, "sides": {"l": {"kerb": 2}}, "id": "road_equiv_kerb"}),
    "wall": _wall,
    "border": lambda run, base: _road_edit(run, {"way": 278303102, "t0": 0, "t1": 1, "width": 7.5, "id": "road_equiv_border"}),
    "none": lambda run, base: None,
}


def _bytes(p: Path) -> bytes | None:
    try:
        return p.read_bytes()
    except FileNotFoundError:
        return None


def compare(full: Path, loc: Path, base: Path) -> dict:
    diff, same = [], 0

    def check(name: str, a: bytes | None, b: bytes | None) -> None:
        nonlocal same
        if a == b:
            same += 1
        else:
            diff.append({"file": name, "full": None if a is None else len(a), "local": None if b is None else len(b)})

    v1 = Path("public/data/v1")
    for f in rebuild.WRITTEN_V1:
        check(str(v1 / f), _bytes(full / v1 / f), _bytes(loc / v1 / f))
    st = Path("pipeline/cache/stage")
    for f in ("clear.pkl", "walls.pkl"):
        check(str(st / f), _bytes(full / st / f), _bytes(loc / st / f))
    # roads.pkl: whole, and without its stats (wall-clock seconds) when the whole file differs
    a, b = _bytes(full / st / "roads.pkl"), _bytes(loc / st / "roads.pkl")
    if a == b:
        same += 1
    else:
        ra, rb = pickle.loads(a), pickle.loads(b)
        keys = [k for k in sorted(set(ra) | set(rb)) if k != "stats"]
        bad = [k for k in keys if pickle.dumps(ra.get(k), 5) != pickle.dumps(rb.get(k), 5)]
        if bad:
            chunks = []
            if "chunks" in bad:
                ca, cb = ra["chunks"], rb["chunks"]
                chunks = [list(k) for k in sorted(set(ca) | set(cb)) if pickle.dumps(ca.get(k), 5) != pickle.dumps(cb.get(k), 5)]
            diff.append({"file": str(st / "roads.pkl"), "keys": bad, "chunks": chunks[:40], "n_chunks": len(chunks)})
        else:
            same += 1
    check("interchanges.gen.ts", _bytes(full / "interchanges.gen.ts"), _bytes(loc / "interchanges.gen.ts"))
    sites = sorted({p.name for p in (full / "blender" / "sites").iterdir()} | {p.name for p in (loc / "blender" / "sites").iterdir()})
    for s in sites:
        check(f"blender/sites/{s}", _bytes(full / "blender" / "sites" / s), _bytes(loc / "blender" / "sites" / s))
    # the packs: the full run's every one against the local run's own, or the base's where it wrote none
    fp, lp, bp = full / "stage" / "v1" / "packs", loc / "stage" / "v1" / "packs", base / "stage" / "v1" / "packs"
    names = sorted({p.name for p in fp.iterdir()} | {p.name for p in lp.iterdir()})
    wrote = 0
    for n in names:
        mine = _bytes(lp / n)
        wrote += mine is not None
        check(f"packs/{n}", _bytes(fp / n), mine if mine is not None else _bytes(bp / n))
    # the manifest: every pack entry and the totals (not `generated`, `stats`: a whole pack run's own)
    ma = json.loads((full / "stage" / "v1" / "manifest.json").read_text())
    mb = json.loads((loc / "stage" / "v1" / "manifest.json").read_text())
    for k in ("packs", "bytes", "files", "frame", "packGrid", "version"):
        check(f"manifest.json {k}", json.dumps(ma.get(k), sort_keys=True).encode(), json.dumps(mb.get(k), sort_keys=True).encode())
    return {"same": same, "differ": diff, "local_wrote_packs": wrote}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("run", "compare"))
    ap.add_argument("args", nargs="+")
    ap.add_argument("--base")
    ap.add_argument("--runs", default="/private/tmp/accra-runs")
    ap.add_argument("--pkg", default=str(T / "pipeline" / "accra_pipeline"))
    ap.add_argument("--edits-src", default=str(T / "public" / "edits"))
    ap.add_argument("--sites-src", default=str(T / "blender" / "sites"))
    ap.add_argument("--only", choices=("full", "local"))
    a = ap.parse_args()
    runs = Path(a.runs)
    if a.what == "compare":
        f, l, b = (runs / n for n in a.args)
    else:
        case = a.args[0]
        base = runs / a.base
        f, l, b = runs / f"eq-{case}-full", runs / f"eq-{case}-local", base
        common = ["--runs", str(runs), "--keep"]
        for run, mode in ((f, "full"), (l, "local")):
            if a.only and a.only != mode:
                continue
            if mode == "full" and (run / "rebuild.json").exists():
                print(f"{case} full: {run} rebuilt whole already, used as it is", flush=True)
                continue
            t0 = time.time()
            rebuild.mkroot(run, Path(a.pkg), "copy", Path(a.edits_src), Path(a.sites_src))
            CASES[case](run, base)
            print(f"{case} {mode}: run root ready ({time.time() - t0:.1f} s)", flush=True)
            extra = ["--base", a.base] if mode == "local" else []
            p = subprocess.run([sys.executable, str(HERE / "rebuild.py"), f"--{mode}", run.name, *common, *extra])
            if p.returncode:
                raise SystemExit(f"{case} {mode} failed")
        if a.only:
            return
    t0 = time.time()
    r = compare(f, l, b)
    r["seconds"] = {m: json.loads((run / "rebuild.json").read_text())["total"] for m, run in (("full", f), ("local", l)) if (run / "rebuild.json").exists()}
    (l / "equiv.json").write_text(json.dumps(r, indent=1) + "\n")
    print(f"equiv {f.name} vs {l.name}: {r['same']} files the same, {len(r['differ'])} differ "
          f"(the local run wrote {r['local_wrote_packs']} packs; compared in {time.time() - t0:.0f} s)")
    for d in r["differ"][:30]:
        print("  DIFFERS", json.dumps(d))
    sys.exit(1 if r["differ"] else 0)


if __name__ == "__main__":
    main()
