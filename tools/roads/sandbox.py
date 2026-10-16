"""The roads stage run in a sandbox: `roads.run()` with a given edits file, reading the real stage inputs and writing
every output into a scratch directory, so nothing other sessions work from is touched (roads.pkl, clear.pkl, the
v1 json files, grade.bin, the Blender site files).

    cd pipeline && uv run python ../tools/roads/sandbox.py --edits=<city-edits.json> --out=<dir> [--roads=<roads.py>] [--inputs=<dir>]
    cd pipeline && uv run python ../tools/roads/sandbox.py --compare <dir a> <dir b>

`--out` must lie outside the repository. Under it: `stage/` (the real stage's inputs as symlinks, and the stage's
roads.pkl and clear.pkl), `repo/public/data/v1/` (ways.json, ways-baked.json, ways-edit.json, signals.json, grade.bin),
`repo/blender/sites/` (the cut sites) and `run.json` (the stage time, the edits file, what was written). `--roads` runs
another copy of roads.py in its place (e.g. `git show HEAD:pipeline/accra_pipeline/roads.py > /tmp/roads_head.py`), for
a before and after on one machine. `--inputs` reads the stage's inputs from another directory than pipeline/cache/stage:
other sessions rewrite those (terrain.npz, osm.pkl) while they work, so a before and an after that must agree to the
byte read a frozen copy (`cp -c` on APFS clones them without taking space:
`mkdir F && cp -c pipeline/cache/stage/{osm.pkl,buildings.pkl,terrain.npz,s2_composite.npz,s2_part0.npz} F/`).
After the run every file under pipeline/cache/stage, public/data/v1, public/edits and blender/sites is checked against
its size and time before it: a change there is printed (it can also be another session's; the stage itself writes only
under `--out`).

`--compare` sets two sandbox runs side by side: roads.pkl decoded (geometries by their exact WKB, arrays by value,
numbers exactly), the json files decoded, grade.bin and the site files by their bytes; every difference is counted, the
first 12 printed and the rest summed up by where they are. Items in another order count as differences (the packs'
bytes change with the order). ways-edit.json is compared row by row on the fields both versions have when only one of them is v2.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import pickle
import sys
import time
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "pipeline"))

WATCHED = [REPO / "pipeline" / "cache" / "stage", REPO / "public" / "data" / "v1", REPO / "public" / "edits",
           REPO / "blender" / "sites"]
OUTPUTS = {"roads.pkl", "clear.pkl"}          # what the stage writes into its stage directory: never symlinked


def snapshot() -> dict:
    out = {}
    for top in WATCHED:
        for dirpath, _dirs, files in os.walk(top):
            for f in files:
                p = Path(dirpath) / f
                try:
                    st = p.lstat()
                except OSError:
                    continue
                out[str(p)] = (st.st_size, st.st_mtime_ns)
    return out


def load_roads(path: str | None):
    """the roads module: the package's own, or another copy of roads.py run as it (relative imports and the worker
    processes' pickled functions find it under the package's name)"""
    if not path:
        from accra_pipeline import roads
        return roads
    import accra_pipeline
    spec = importlib.util.spec_from_file_location("accra_pipeline.roads", path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["accra_pipeline.roads"] = mod
    spec.loader.exec_module(mod)
    accra_pipeline.roads = mod
    return mod


def run(args) -> None:
    out = Path(args.out).resolve()
    if out == REPO or REPO in out.parents:
        sys.exit(f"--out must lie outside the repository ({REPO})")
    edits = Path(args.edits).resolve()
    if not edits.exists():
        sys.exit(f"no edits file {edits}")
    stage, root = out / "stage", out / "repo"
    v1, sites = root / "public" / "data" / "v1", root / "blender" / "sites"
    for d in (stage, v1, sites):
        d.mkdir(parents=True, exist_ok=True)
    real = Path(args.inputs).resolve() if args.inputs else REPO / "pipeline" / "cache" / "stage"
    for p in stage.iterdir():                  # what a run before left: links renewed, outputs gone
        if p.is_symlink() or p.name in OUTPUTS:
            p.unlink()
    for p in real.iterdir():
        if p.name not in OUTPUTS:
            (stage / p.name).symlink_to(p)
    assert not any((stage / n).is_symlink() for n in OUTPUTS)

    roads = load_roads(args.roads)
    from accra_pipeline import clearance, cuts
    roads.STAGE = stage
    roads.CACHE = root / "pipeline" / "cache"          # the writers' CACHE.parent.parent is the sandbox's repo
    roads.EDITS = edits
    clearance.STAGE = stage
    cuts.ROOT = root
    os.environ["GRADE_OUT"] = str(v1 / "grade.bin")

    before = snapshot()
    t0 = time.time()
    roads.run()
    took = time.time() - t0
    after = snapshot()
    changed = sorted(p for p in set(before) | set(after) if before.get(p) != after.get(p))
    written = sorted(str(p.relative_to(out)) for p in out.rglob("*") if p.is_file() and not p.is_symlink())
    (out / "run.json").write_text(json.dumps({"edits": str(edits), "roads": args.roads or "accra_pipeline/roads.py", "inputs": str(real),
                                              "seconds": round(took, 1), "written": written, "repo_changed": changed}, indent=1))
    print(f"sandbox: the roads stage ran in {took:.0f} s; {len(written)} files under {out}", file=sys.stderr)
    if changed:
        print(f"sandbox: {len(changed)} files in the repository changed during the run (another session's, or a leak):", file=sys.stderr)
        for p in changed[:40]:
            print(f"    {p}: {before.get(p)} -> {after.get(p)}", file=sys.stderr)
    else:
        print("sandbox: nothing under pipeline/cache/stage, public/data/v1, public/edits or blender/sites changed", file=sys.stderr)


# ------------------------------------------------------------------------------------------- comparing two runs
def _diff(a, b, path: str, out: list, limit: int = 0) -> None:
    """every difference between a and b, as "path: what" lines (`limit`: stop after that many)"""
    import numpy as np
    import shapely
    if limit and len(out) >= limit:
        return
    if isinstance(a, shapely.Geometry) or isinstance(b, shapely.Geometry):
        if not (isinstance(a, shapely.Geometry) and isinstance(b, shapely.Geometry)) or shapely.to_wkb(a) != shapely.to_wkb(b):
            out.append(f"{path}: geometry {getattr(a, 'geom_type', type(a).__name__)} differs")
        return
    if isinstance(a, np.ndarray) or isinstance(b, np.ndarray):
        if not (isinstance(a, np.ndarray) and isinstance(b, np.ndarray)) or a.shape != b.shape or a.dtype != b.dtype \
                or not np.array_equal(a, b, equal_nan=a.dtype.kind == "f"):
            out.append(f"{path}: array differs")
        return
    if isinstance(a, dict) and isinstance(b, dict):
        if set(a) != set(b):
            out.append(f"{path}: keys {sorted(map(str, set(a) ^ set(b)))[:8]} in one only")
        for k in a:
            if k in b:
                _diff(a[k], b[k], f"{path}[{k!r}]", out, limit)
        return
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        if type(a) is not type(b) or len(a) != len(b):
            out.append(f"{path}: {type(a).__name__} of {len(a)} vs {type(b).__name__} of {len(b)}")
            return
        for i, (x, y) in enumerate(zip(a, b)):
            _diff(x, y, f"{path}[{i}]", out, limit)
        return
    if type(a) is not type(b) or a != b:
        if not (isinstance(a, float) and isinstance(b, float) and a != a and b != b):
            out.append(f"{path}: {a!r} vs {b!r}")


def _edit_rows(d: dict) -> dict:
    """ways-edit.json rows by (id, t0, t1) on the fields every version has (v1's simplified line left out)"""
    names = d.get("names", [])
    return {(r[0], r[6], r[7]): (r[1], r[2], r[3], r[4] & 15, names[r[5]] if r[5] >= 0 else None, r[8]) for r in d["ways"]}


def compare(a: Path, b: Path) -> int:
    bad = 0
    for rel in sorted({str(p.relative_to(a)) for p in a.rglob("*") if p.is_file() and not p.is_symlink()}
                      | {str(p.relative_to(b)) for p in b.rglob("*") if p.is_file() and not p.is_symlink()}):
        if rel == "run.json":
            continue
        pa, pb = a / rel, b / rel
        if not pa.exists() or not pb.exists():
            print(f"{rel}: only in {'b' if not pa.exists() else 'a'}")
            bad += 1
            continue
        out: list = []
        how = "bytes"
        import re
        if rel.endswith(".pkl"):
            how = "decoded"
            with open(pa, "rb") as f:
                da = pickle.load(f)
            with open(pb, "rb") as f:
                db = pickle.load(f)
            _diff(da, db, "", out)
        elif rel.endswith(".json") and rel.endswith("ways-edit.json"):
            da, db = json.loads(pa.read_text()), json.loads(pb.read_text())
            if da.get("v") == db.get("v"):
                how = "decoded"
                _diff(da, db, "", out)
            else:
                how = f"decoded, v{da.get('v')} against v{db.get('v')} on their common fields"
                ra, rb = _edit_rows(da), _edit_rows(db)
                if set(ra) != set(rb):
                    out.append(f"rows {len(ra)} vs {len(rb)}, {len(set(ra) ^ set(rb))} in one only")
                for k in sorted(set(ra) & set(rb)):
                    if ra[k] != rb[k] and len(out) < 12:
                        out.append(f"row {k}: {ra[k]} vs {rb[k]}")
        elif rel.endswith(".json"):
            how = "decoded"
            _diff(json.loads(pa.read_text()), json.loads(pb.read_text()), "", out)
        elif pa.read_bytes() != pb.read_bytes():
            out.append("bytes differ")
        print(f"{rel}: {'identical' if not out else f'DIFFERS in {len(out)} places'} ({how}, {pa.stat().st_size:,} / {pb.stat().st_size:,} bytes)")
        for line in out[:12]:
            print(f"    {line}")
        if len(out) > 12:
            kinds = Counter(re.sub(r"\[\(?-?\d+(, -?\d+)?\)?\]", "[*]", line.split(":")[0]) for line in out)
            print(f"    ... by place: {dict(kinds.most_common(12))}")
        bad += bool(out)
    return bad


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--edits", default=str(REPO / "public" / "edits" / "city-edits.json"))
    ap.add_argument("--out")
    ap.add_argument("--roads", help="another roads.py to run in place of the package's")
    ap.add_argument("--inputs", help="the stage's inputs from here instead of pipeline/cache/stage (a frozen copy)")
    ap.add_argument("--compare", nargs=2, metavar=("A", "B"))
    args = ap.parse_args()
    if args.compare:
        sys.exit(1 if compare(Path(args.compare[0]).resolve(), Path(args.compare[1]).resolve()) else 0)
    if not args.out:
        ap.error("--out is needed")
    run(args)


if __name__ == "__main__":
    main()
