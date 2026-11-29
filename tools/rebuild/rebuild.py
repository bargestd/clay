#!/usr/bin/env python3
"""Rebuild the world's data in a run root, whole or local (docs/worklog/local-rebuild-session.md).

  python3 tools/rebuild/rebuild.py --full NAME
      Today's stages in today's order, as the editor's bake and a whole run do them (roads, kits, plots, traffic with
      walkroom, pack), with nothing of the local rebuild in their path (ACCRA_MEMO unset), packed whole into
      RUN/stage/v1. Byte for byte what `npm run data -- roads plots traffic pack` writes, but in the run root.

  python3 tools/rebuild/rebuild.py --local NAME [--base live|RUN0] [--bbox x0,y0,x1,y1] [--into DIR]
      The same stages from the cache (ACCRA_MEMO=pipeline/cache/memo): roads' chunks and plots' tiles whose inputs did
      not change are read, not computed; traffic runs on the roads stage's own ways (forked from it) instead of running
      the roads stage again; only the road, building and wall packs that differ from the base are written, into
      RUN/stage/v1, with the base's manifest patched for them. The first run fills the cache (a whole run's time).
      --base: what the result is compared with: `live` (public/data/v1 and pipeline/cache/stage; the default) or an
      earlier run root's name (its stage/v1 and its stage pickles).
      --bbox: local metres; the packs that changed outside it (+ PACK_MARGIN) are listed as a warning: the change
      reached further than said (a road's classifier flip, a renumbering).
      --into DIR: the changed files copied into DIR (a ?data= view folder), each beside its old one and renamed over it,
      the manifest last. Never public/data/v1: going live is the editor's bake (with the edits carried), on Kobina's
      word.

Common options: --runs DIR (where run roots go; default /private/tmp/accra-runs), --edits copy|link (public/edits in the
run root: a copy taken now (default; tests change it) or a link to the live one), --pkg DIR (the pipeline package to
copy: default the tree's), --edits-src / --sites-src (frozen copies for tests), --keep (do not delete an existing run root of that name: refuse).

Every step is niced (nice -n 10). The run root's public/data/v1 links to the live files it does not write; packs are only
ever written into RUN/stage/v1.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

T = Path(__file__).resolve().parents[2]
WRITTEN_V1 = ("grade.bin", "signals.json", "traffic.bin", "ways.json", "ways-edit.json", "ways-baked.json", "walkroom.bin")
WRITTEN_STAGE = ("roads.pkl", "clear.pkl", "walls.pkl")
PACK_MARGIN = 1000.0
MEMO = T / "pipeline" / "cache" / "memo"


def clone(src: Path, dst: Path) -> None:
    """an APFS clone (cp -c): no disk until one side changes"""
    subprocess.run(["cp", "-cR", str(src), str(dst)], check=True)


def mkroot(run: Path, pkg: Path, edits: str, edits_src: Path, sites_src: Path) -> None:
    """a run root as tools/roads/mkrun.sh makes one, with clones instead of copies"""
    if run.exists():
        shutil.rmtree(run)
    for d in ("pipeline/cache/stage", "public/data/v1", "blender", "stage/v1", "docs"):  # (pack.run writes docs/data-report.md)
        (run / d).mkdir(parents=True, exist_ok=True)
    clone(pkg, run / "pipeline" / "accra_pipeline")
    shutil.rmtree(run / "pipeline" / "accra_pipeline" / "__pycache__", ignore_errors=True)
    for f in ("pyproject.toml", "uv.lock", "sources.lock.json"):
        clone(T / "pipeline" / f, run / "pipeline" / f)
    (run / "pipeline" / ".venv").symlink_to(T / "pipeline" / ".venv")
    for f in (T / "pipeline" / "cache").iterdir():
        if f.name not in ("stage", "memo"):
            (run / "pipeline" / "cache" / f.name).symlink_to(f)
    for f in (T / "pipeline" / "cache" / "stage").iterdir():
        dst = run / "pipeline" / "cache" / "stage" / f.name
        clone(f, dst) if f.name in WRITTEN_STAGE else dst.symlink_to(f)
    for f in (T / "public" / "data" / "v1").iterdir():
        dst = run / "public" / "data" / "v1" / f.name
        clone(f, dst) if f.name in WRITTEN_V1 else dst.symlink_to(f)
    if edits == "copy":
        clone(edits_src, run / "public" / "edits")
    else:
        (run / "public" / "edits").symlink_to(T / "public" / "edits")
    for d in ("src", "tools", "node_modules"):
        (run / d).symlink_to(T / d)
    clone(sites_src, run / "blender" / "sites")
    for d in ("landmarks", "lib"):
        (run / "blender" / d).symlink_to(T / "blender" / d)


class Steps:
    """each step timed and logged into RUN/<step>.log"""

    def __init__(self, run: Path, memo: bool):
        self.run, self.times = run, {}
        self.env = {k: v for k, v in os.environ.items() if k != "ACCRA_MEMO"}
        self.env["PYTHONUNBUFFERED"] = "1"
        if memo:
            self.env["ACCRA_MEMO"] = str(MEMO)
        self.py = str(run / "pipeline" / ".venv" / "bin" / "python")

    def __call__(self, name: str, args: list[str], env: dict | None = None, cwd: Path | None = None) -> str:
        t0 = time.time()
        log = self.run / f"{name}.log"
        with open(log, "w") as f:
            p = subprocess.run(["nice", "-n", "10", *args], cwd=cwd or self.run / "pipeline", env={**self.env, **(env or {})},
                               stdout=subprocess.PIPE, stderr=f, text=True)
            f.write(p.stdout)
        self.times[name] = round(time.time() - t0, 1)
        print(f"  {name}: {self.times[name]:.0f} s", flush=True)
        if p.returncode:
            raise SystemExit(f"{name} failed ({p.returncode}): see {log}")
        return p.stdout


def full(run: Path, steps: Steps) -> None:
    grade = {"GRADE_OUT": str(run / "public" / "data" / "v1" / "grade.bin")}
    steps("roads", [steps.py, "-m", "accra_pipeline.run", "roads"], grade)
    steps("kits", [steps.py, "../tools/roads/interchanges.py", f"--out={run / 'interchanges.gen.ts'}"])
    steps("plots", [steps.py, "-m", "accra_pipeline.run", "plots"])
    steps("traffic", [steps.py, "-m", "accra_pipeline.traffic"])
    out = run / "stage" / "v1"
    steps("pack", [steps.py, "-c", f"from pathlib import Path\nimport accra_pipeline.pack as p\np.OUT = Path({str(out)!r})\np.run()"])


def local(run: Path, steps: Steps, base_data: Path, base_stage: Path, base_files: Path) -> dict:
    grade = {"GRADE_OUT": str(run / "public" / "data" / "v1" / "grade.bin")}
    me = str(Path(__file__).resolve().parent / "stages.py")
    for f in (".go-traffic", ".traffic-done", ".traffic.pid"):
        (run / f).unlink(missing_ok=True)
    steps("roads", [steps.py, me, "roads", str(run)], grade)
    told = {}
    out = steps("roadpacks", [steps.py, me, "pack", str(run), "roads", str(base_data), str(base_stage)])
    told["roads"] = json.loads(out.strip().splitlines()[-1][5:])
    steps("kits", [steps.py, "../tools/roads/interchanges.py", f"--out={run / 'interchanges.gen.ts'}"])
    steps("plots", [steps.py, "-m", "accra_pipeline.run", "plots"])
    (run / ".go-traffic").write_text("go\n")
    t0 = time.time()
    out = steps("wallpacks", [steps.py, me, "pack", str(run), "walls", str(base_data), str(base_stage)])
    told["walls"] = json.loads(out.strip().splitlines()[-1][5:])
    done = run / ".traffic-done"
    while not done.exists():
        time.sleep(0.5)
    status = done.read_text()
    steps.times["traffic (after the walls)"] = round(time.time() - t0, 1)
    print(f"  traffic: {steps.times['traffic (after the walls)']:.0f} s after the walls", flush=True)
    if status != "ok":
        raise SystemExit(f"traffic failed: see {run / 'traffic.log'}\n{status}")
    # the stage's city-wide files: changed or not, against the base
    told["files"] = [f for f in WRITTEN_V1 if not same(run / "public" / "data" / "v1" / f, base_files / f)]
    for f in told["files"]:
        clone(run / "public" / "data" / "v1" / f, run / "stage" / "v1" / f)
    return told


def same(a: Path, b: Path) -> bool:
    return a.exists() and b.exists() and a.stat().st_size == b.stat().st_size and a.read_bytes() == b.read_bytes()


def outside_bbox(changed: list[str], bbox: list[float]) -> list[str]:
    """the changed packs whose 2 km square lies wholly outside the bbox + PACK_MARGIN"""
    sys.path.insert(0, str(T / "pipeline"))
    from accra_pipeline.frame import CHUNK, CHUNKS_PER_PACK, DETAIL
    size = CHUNK * CHUNKS_PER_PACK
    x0, y0, x1, y1 = bbox[0] - PACK_MARGIN, bbox[1] - PACK_MARGIN, bbox[2] + PACK_MARGIN, bbox[3] + PACK_MARGIN
    far = []
    for f in changed:
        name = Path(f).stem
        if name.count("_") != 2:
            continue
        _, i, j = name.split("_")
        px, py = DETAIL[0] + int(i) * size, DETAIL[1] + int(j) * size
        if px > x1 or px + size < x0 or py > y1 or py + size < y0:
            far.append(f)
    return far


def splice(run: Path, into: Path, files: list[str]) -> None:
    """the changed files into a view folder: each written beside its old one and renamed over it, the manifest last"""
    if into.resolve() == (T / "public" / "data" / "v1").resolve():
        raise SystemExit("--into public/data/v1 refused: going live is the editor's bake, on Kobina's word")
    for f in files + ["manifest.json"]:
        src, dst = run / "stage" / "v1" / f, into / f
        if dst.is_symlink():
            dst.unlink()
        tmp = dst.with_name(dst.name + ".tmp")
        shutil.copyfile(src, tmp)
        os.replace(tmp, dst)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--full", metavar="NAME")
    g.add_argument("--local", metavar="NAME")
    ap.add_argument("--base", default="live")
    ap.add_argument("--bbox")
    ap.add_argument("--into")
    ap.add_argument("--runs", default=os.environ.get("RUNS", "/private/tmp/accra-runs"))
    ap.add_argument("--edits", choices=("copy", "link"), default="copy")
    ap.add_argument("--pkg", default=str(T / "pipeline" / "accra_pipeline"))
    ap.add_argument("--edits-src", default=str(T / "public" / "edits"), help="where --edits copy copies from (a frozen copy for tests)")
    ap.add_argument("--sites-src", default=str(T / "blender" / "sites"), help="blender/sites to copy (a frozen copy for tests)")
    ap.add_argument("--keep", action="store_true", help="use the run root as it is (its inputs already changed by hand)")
    a = ap.parse_args()
    name = a.full or a.local
    run = Path(a.runs) / name
    t0 = time.time()
    if not a.keep:
        mkroot(run, Path(a.pkg), a.edits, Path(a.edits_src), Path(a.sites_src))
    print(f"run root {run} ({time.time() - t0:.1f} s)", flush=True)
    steps = Steps(run, memo=bool(a.local))
    result: dict = {"mode": "full" if a.full else "local", "run": str(run)}
    if a.full:
        full(run, steps)
    else:
        if a.base == "live":
            base_data, base_stage = T / "public" / "data" / "v1", T / "pipeline" / "cache" / "stage"
            base_files = base_data
        else:
            b = Path(a.runs) / a.base
            base_data, base_stage = b / "stage" / "v1", b / "pipeline" / "cache" / "stage"
            base_files = b / "public" / "data" / "v1"           # (the stage's city-wide files: where its run wrote them)
        told = local(run, steps, base_data, base_stage, base_files)
        changed = told["roads"]["changed"] + told["walls"]["changed"] + told["files"]
        result.update(changed=changed, outside=told["roads"]["outside"] + told["walls"]["outside"])
        if a.bbox:
            result["beyond_bbox"] = outside_bbox(changed, [float(v) for v in a.bbox.split(",")])
            if result["beyond_bbox"]:
                print(f"  WARNING: changed beyond the bbox + {PACK_MARGIN:.0f} m: {result['beyond_bbox']}", flush=True)
        if a.into:
            splice(run, Path(a.into), [f for f in changed])
            result["into"] = a.into
        memo_stats = MEMO / "last-run.json"
        if memo_stats.exists():
            result["memo"] = json.loads(memo_stats.read_text())
    result["seconds"] = steps.times
    result["total"] = round(time.time() - t0, 1)
    (run / "rebuild.json").write_text(json.dumps(result, indent=1) + "\n")
    print(f"{result['mode']} rebuild in {result['total']:.0f} s -> {run / 'stage' / 'v1'}", flush=True)
    print("rebuild " + json.dumps(result), flush=True)


if __name__ == "__main__":
    main()
