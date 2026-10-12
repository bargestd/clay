"""Pack the compound walls alone, without a full `pack` run: the wall packs (`packs/w_i_j.bin`) and the manifest's wall sizes.
   cd pipeline && PYTHONPATH=. uv run python ../tools/walls/packwalls.py STAGING_DIR [--walls=walls.pkl] [--publish]
Writes STAGING_DIR/packs/w_*.bin and STAGING_DIR/manifest.json (the live manifest with the wall entries replaced), and
prints the sizes before and after. `--publish` then copies the wall packs that changed into public/data/v1 (each file
replaced whole, so a page fetching one never sees half of it) and the manifest last. A full `pack` later writes the same
files from walls.pkl; this is for changing the walls while other sessions' pages are reading the packs."""
import json
import os
import pickle
import shutil
import sys
from pathlib import Path

import accra_pipeline.pack as pack
from accra_pipeline.fetch import CACHE

args = [a for a in sys.argv[1:] if not a.startswith("--")]
opts = dict(a[2:].split("=", 1) if "=" in a else (a[2:], "1") for a in sys.argv[1:] if a.startswith("--"))
stage = Path(args[0]).resolve()
live = pack.OUT
with open(CACHE / "stage" / opts.get("walls", "walls.pkl"), "rb") as f:
    W = pickle.load(f)
manifest = json.loads((live / "manifest.json").read_text())
before = sum(p.get("wallBytes", 0) for p in manifest["packs"])
for p in manifest["packs"]:
    p.pop("walls", None)
    p.pop("wallBytes", None)
if (stage / "packs").exists():
    for old in (stage / "packs").glob("w_*.bin"):
        old.unlink()
pack.OUT = stage
total = pack.write_walls(W, manifest["packs"])
manifest["bytes"]["wallPacks"] = sum(p.get("wallBytes", 0) for p in manifest["packs"])
if "walls" in manifest.get("stats", {}).get("buildings", {}):
    manifest["stats"]["buildings"]["walls"] = {**W["stats"], "packed": total}
(stage / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
print(f"walls: {total}")
print(f"wall packs: {before / 1e6:.2f} MB -> {manifest['bytes']['wallPacks'] / 1e6:.2f} MB in {sum(1 for p in manifest['packs'] if 'walls' in p)} files")
if "publish" in opts:
    changed = 0
    for src in sorted((stage / "packs").glob("w_*.bin")):
        dst = live / "packs" / src.name
        if dst.exists() and dst.read_bytes() == src.read_bytes():
            continue
        tmp = dst.with_suffix(".tmp")
        shutil.copyfile(src, tmp)
        os.replace(tmp, dst)
        changed += 1
    gone = [d for d in (live / "packs").glob("w_*.bin") if not (stage / "packs" / d.name).exists()]
    tmp = live / "manifest.json.tmp"
    shutil.copyfile(stage / "manifest.json", tmp)
    os.replace(tmp, live / "manifest.json")
    for d in gone:                                         # after the manifest no longer names them
        d.unlink()
    print(f"published: {changed} wall packs replaced, {len(gone)} removed, manifest updated")
