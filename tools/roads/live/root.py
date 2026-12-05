"""The live road preview's root (pipeline/cache/live/root): a folder laid out as the repository is, where the roads
stage reads the city and writes what it writes, never the live files. Made with APFS clones (cp -c: no disk until a
side changes).

Everything the stage writes is the root's own file (roads.pkl, clear.pkl in the stage; ways.json, ways-baked.json,
ways-edit.json, signals.json, grade.bin in public/data/v1; the site files in blender/sites; the edits it reads, which
the preview writes for each run). Its two big inputs (osm.pkl, buildings.pkl) are written cut to each window. What it
only reads is linked, src included (clearance.protected_keys reads the hand-built buildings there: without them the
stage clears buildings the bake keeps). The package is a clone of the tree's with the preview's hooks put in
(hooks.py), made again when the tree's package changes (`stale`).
"""
from __future__ import annotations

import hashlib
import shutil
import subprocess
from pathlib import Path

from hooks import apply as apply_hooks

T = Path(__file__).resolve().parents[3]
OWN_STAGE = ("roads.pkl", "clear.pkl", "osm.pkl", "buildings.pkl")
OWN_V1 = ("ways.json", "ways-baked.json", "ways-edit.json", "signals.json", "grade.bin")
#: cache folders the stage never reads, or that are the preview's own
SKIP_CACHE = ("stage", "memo", "live", "bake")


def clone(src: Path, dst: Path) -> None:
    subprocess.run(["cp", "-cR", str(src), str(dst)], check=True)


def package_hash(pkg: Path) -> str:
    h = hashlib.blake2b(digest_size=16)
    for p in sorted(pkg.glob("*.py")):
        h.update(p.name.encode())
        h.update(p.read_bytes())
    h.update((Path(__file__).parent / "hooks.py").read_bytes())
    return h.hexdigest()


def make(root: Path, tree: Path = T) -> str:
    """the root made afresh; returns the tree package's hash"""
    if root.exists():
        shutil.rmtree(root)
    for d in ("pipeline/cache/stage", "public/data/v1", "public/edits", "blender"):
        (root / d).mkdir(parents=True, exist_ok=True)
    h = package_hash(tree / "pipeline" / "accra_pipeline")
    clone(tree / "pipeline" / "accra_pipeline", root / "pipeline" / "accra_pipeline")
    shutil.rmtree(root / "pipeline" / "accra_pipeline" / "__pycache__", ignore_errors=True)
    apply_hooks(root / "pipeline" / "accra_pipeline" / "roads.py")
    (root / "pipeline" / ".venv").symlink_to(tree / "pipeline" / ".venv")
    for f in (tree / "pipeline" / "cache").iterdir():
        if f.name not in SKIP_CACHE:
            (root / "pipeline" / "cache" / f.name).symlink_to(f)
    for f in (tree / "pipeline" / "cache" / "stage").iterdir():
        if f.name not in OWN_STAGE:
            (root / "pipeline" / "cache" / "stage" / f.name).symlink_to(f)
    for f in (tree / "public" / "data" / "v1").iterdir():
        dst = root / "public" / "data" / "v1" / f.name
        clone(f, dst) if f.name in OWN_V1 else dst.symlink_to(f)
    for f in (tree / "public" / "edits").iterdir():
        if f.is_file() and f.name in ("city-edits.json", "world.json"):
            clone(f, root / "public" / "edits" / f.name)
    (root / "src").symlink_to(tree / "src")
    clone(tree / "blender" / "sites", root / "blender" / "sites")
    for d in ("landmarks", "lib"):
        if (tree / "blender" / d).exists():
            (root / "blender" / d).symlink_to(tree / "blender" / d)
    bad = check(root)
    if bad:
        raise RuntimeError(f"the live root links what the stage writes: {bad}")
    (root / "package.hash").write_text(h)
    return h


def stale(root: Path, tree: Path = T) -> bool:
    """whether the tree's pipeline package (or the hooks) differs from what the root was made from"""
    try:
        return (root / "package.hash").read_text() != package_hash(tree / "pipeline" / "accra_pipeline")
    except OSError:
        return True


def check(root: Path) -> list[str]:
    """the files the stage writes that are links (each must be the root's own)"""
    bad = []
    for n in OWN_STAGE:
        if (root / "pipeline" / "cache" / "stage" / n).is_symlink():
            bad.append(f"stage/{n}")
    for n in OWN_V1:
        if (root / "public" / "data" / "v1" / n).is_symlink():
            bad.append(f"v1/{n}")
    for d in ("blender/sites", "public/edits"):
        if (root / d).is_symlink():
            bad.append(d)
    return bad
