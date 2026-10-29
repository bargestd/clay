"""The cars' catalogue (public/data/v1/cars/cars.json) changed from the editor's vehicles' viewer (Kobina, 24 Oct 2026:
"make it possible to: add a new vehicle, remove a vehicle"), through the dev server (tools/vite.world.ts /__cars); each
is followed there by a pack of the vehicles (tools/npc/pack_models.py --vehicles), which is what the game and the viewer
read.

    python3 tools/models/catalogue.py add <model file> --name=<slug> --title=<title> --role=<role> [--make=] [--weight=1]
        [--author=] [--licence=] [--source=] [--length=<m>] [--turn=<deg>]
    python3 tools/models/catalogue.py remove <id>
    python3 tools/models/catalogue.py restore <id>
    python3 tools/models/catalogue.py removed

add: converted as the catalogue's cars were (tools/models/convert.mjs into models/converted-full, the source's own
geometry at the near level, 4,000 and 1,500 triangles below it), published (tools/models/publish.py record) and put in
the catalogue in place of a car of the same id. The credits a Sketchfab file carries are kept where none are given.
remove: the car's folder and its record moved to models/removed-cars (removed.json), not deleted; restore puts them back.
removed: what is there, as JSON.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from publish import OUT, REMOVED, ROOT, record  # noqa: E402

SRC = ROOT / "models" / "converted-full"
CAT = OUT / "cars.json"
ROLES = ("sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto")


def read(p: Path) -> list[dict]:
    try:
        return json.loads(p.read_text())["cars"]
    except (OSError, ValueError, KeyError):
        return []


def write(p: Path, cars: list[dict]) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps({"v": 1, "cars": cars}, indent=1))
    tmp.replace(p)


def opt(args: list[str], k: str, d: str = "") -> str:
    return next((a.split("=", 1)[1] for a in args if a.startswith(f"--{k}=")), d)


def add(args: list[str]) -> None:
    files = [a for a in args if not a.startswith("--")]
    cid, title, role = opt(args, "name"), opt(args, "title"), opt(args, "role")
    if len(files) != 1 or not cid or not title or role not in ROLES:
        raise SystemExit(f"add <model file> --name= --title= --role=({'|'.join(ROLES)})")
    conv = ["node", str(ROOT / "tools/models/convert.mjs"), files[0], f"--out={SRC}", "--lods=0,4000,1500", f"--name={cid}"]
    for k in ("length", "turn"):
        if opt(args, k):
            conv.append(f"--{k}={opt(args, k)}")
    print(f"converting {Path(files[0]).name} as {cid} (Blender: a minute or two)", flush=True)
    if subprocess.run(conv, cwd=ROOT).returncode != 0:
        raise SystemExit("the conversion failed (its lines above say why)")
    m = json.loads((SRC / "index.json").read_text())["models"].get(cid)
    if not m or "files" not in m:
        raise SystemExit(f"the conversion made no model for {cid}")
    cr = dict(m.get("credits") or {})
    for k in ("author", "licence", "source"):
        if opt(args, k):
            cr[k] = opt(args, k)
    m["credits"] = cr
    rec = record(SRC, cid, m, title, opt(args, "make") or title.split(" ")[0], role, float(opt(args, "weight", "1") or 1))
    cars = [c for c in read(CAT) if c["id"] != cid] + [rec]
    write(CAT, cars)
    # (added again after it was removed: no longer in the removed list)
    gone = read(REMOVED / "removed.json")
    if any(c["id"] == cid for c in gone):
        write(REMOVED / "removed.json", [c for c in gone if c["id"] != cid])
    print(f"added {cid}: {rec['title']}, a {role}, {rec['size'][0]:.2f} m, {[f['triangles'] for f in rec['levels']]} triangles")


def remove(cid: str) -> None:
    cars = read(CAT)
    rec = next((c for c in cars if c["id"] == cid), None)
    if not rec:
        raise SystemExit(f"{cid} is not in the catalogue")
    REMOVED.mkdir(parents=True, exist_ok=True)
    if (OUT / cid).exists():
        dest = REMOVED / cid
        if dest.exists():
            dest.rename(REMOVED / f"{cid}.{int(time.time())}")
        shutil.move(str(OUT / cid), str(dest))
    write(REMOVED / "removed.json", [c for c in read(REMOVED / "removed.json") if c["id"] != cid] + [rec | {"removed": int(time.time())}])
    write(CAT, [c for c in cars if c["id"] != cid])
    print(f"removed {cid} ({rec['title']}): its files in {(REMOVED / cid).relative_to(ROOT)}")


def restore(cid: str) -> None:
    gone = read(REMOVED / "removed.json")
    rec = next((c for c in gone if c["id"] == cid), None)
    if not rec:
        raise SystemExit(f"{cid} was not removed")
    if (REMOVED / cid).exists() and not (OUT / cid).exists():
        shutil.move(str(REMOVED / cid), str(OUT / cid))
    rec = {k: v for k, v in rec.items() if k != "removed"}
    write(CAT, [c for c in read(CAT) if c["id"] != cid] + [rec])
    write(REMOVED / "removed.json", [c for c in gone if c["id"] != cid])
    print(f"restored {cid} ({rec['title']})")


def main() -> None:
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    if a[0] == "add":
        add(a[1:])
    elif a[0] in ("remove", "restore") and len(a) == 2:
        (remove if a[0] == "remove" else restore)(a[1])
    elif a[0] == "removed":
        print(json.dumps([{k: c.get(k) for k in ("id", "title", "role", "thumb", "removed")} for c in read(REMOVED / "removed.json")]))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
