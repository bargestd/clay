"""The traffic's vehicles with Kobina's low-poly picks in place of the downloaded cars, packed into a staging folder so
the game and the other sessions keep the live ones until the new ones are measured and seen:

    cd pipeline && uv run python ../tools/models/lowpoly/stage.py [--stage=models/lowpoly-stage] [--live]

<stage>/v1/cars: a catalogue (cars.json) of the G-wagon and the Cybertruck as they are live, and each pick
(picks.json, converted by convert_picks.mjs into models/lowpoly-converted/<id>) published there as
tools/models/publish.py publishes; <stage>/v1/npc: tools/npc/pack_models.py's vehicles packed from that catalogue (its
inputs in src/ are the live ones, linked). --live does it in public/data/v1 instead: the downloaded cars other than the
two kept are moved out of the catalogue with tools/models/catalogue.py's remove (models/removed-cars, nothing deleted).
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools" / "models"))
sys.path.insert(0, str(ROOT / "tools" / "npc"))
import publish  # noqa: E402

KEEP = ("mercedes-benz-g-class-w263", "tesla-cybertruck")
LIVE = ROOT / "public" / "data" / "v1"
live = "--live" in sys.argv
STAGE = LIVE if live else ROOT / next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--stage=")), "models/lowpoly-stage") / "v1"
picks = json.loads((Path(__file__).parent / "picks.json").read_text())["cars"]

cars_dir, npc_dir = STAGE / "cars", STAGE / "npc"
cars_dir.mkdir(parents=True, exist_ok=True)
npc_dir.mkdir(parents=True, exist_ok=True)
old = json.loads((LIVE / "cars" / "cars.json").read_text())["cars"]
if live:
    for c in old:
        if c["id"] not in KEEP and not c["id"].startswith("lp-"):
            subprocess.run([sys.executable, str(ROOT / "tools/models/catalogue.py"), "remove", c["id"]], check=True, cwd=ROOT)
    old = json.loads((LIVE / "cars" / "cars.json").read_text())["cars"]
    cars = [c for c in old if not c["id"].startswith("lp-")]
else:
    if not (npc_dir / "src").exists():
        (npc_dir / "src").symlink_to(LIVE / "npc" / "src")
    cars = []
    for c in old:
        if c["id"] in KEEP:
            shutil.copytree(LIVE / "cars" / c["id"], cars_dir / c["id"], dirs_exist_ok=True)
            cars.append(c)

publish.OUT = cars_dir
for p in picks:
    if p.get("hold"):
        print(f"  {p['id']}: held ({p['hold']})")
        continue
    src = ROOT / "models" / "lowpoly-converted" / p["id"]
    m = json.loads((src / "index.json").read_text())["models"][p["id"]]
    cr = p.get("credits") or {}
    m["credits"] = {"author": cr.get("author", ""), "licence": cr.get("licence", "") or "none (saved from the Sketchfab viewer; Kobina, 28 Oct 2026: use as is)",
                    "source": cr.get("source", "")}
    cars.append(publish.record(src, p["id"], m, p["title"], p.get("make") or p["title"].split(" ")[0], p["role"], float(p["weight"])))
(cars_dir / "cars.json").write_text(json.dumps({"v": 1, "cars": cars}, indent=1))
print(f"{len(cars)} cars -> {cars_dir.relative_to(ROOT)}")

# the vehicles packed from that catalogue
import carpack  # noqa: E402
import pack_models  # noqa: E402
carpack.CARS = cars_dir
pack_models.OUT = npc_dir
pack_models.pack_vehicles()
