"""The converted cars (tools/models/convert.mjs -> models/converted) where the game and the editor can fetch them:
public/data/v1/cars/<id>/<id>.glb, <id>-lod1.glb, <id>-lod2.glb, <id>.jpg (a thumbnail cut from the sheet) and
public/data/v1/cars/cars.json, the catalogue: what each car is, its role in the traffic, its size, levels and credits.

    python3 tools/models/publish.py [--src=models/converted-full]

public/data is generated and not in git; the converted models' licences travel in the catalogue and in each glb's
node extras. The cars added from the editor's vehicles' viewer (tools/models/catalogue.py add) are kept in the catalogue as
they are, and the ones removed there (models/removed-cars) stay out.
"""
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--src=")), "models/converted")
OUT = ROOT / "public" / "data" / "v1" / "cars"
#: where the editor's vehicles' viewer moves a car it removes, with its record (removed.json): nothing is deleted
REMOVED = ROOT / "models" / "removed-cars"

#: what each converted model is: its name, make, the traffic role it plays (wasm/accra-sim M_*: sedan, hatch, suv,
#: pickup, trotro, truck, bus, moto) and how common it is in Accra against the others of its role (a weight)
CARS = {
    "toyota-corolla-2020": ("Toyota Corolla (2020)", "Toyota", "sedan", 3.0),
    "2016-honda-civic-lx-sedan": ("Honda Civic LX (2016)", "Honda", "sedan", 1.5),
    "2022-honda-civic": ("Honda Civic (2022)", "Honda", "sedan", 1.0),
    "car-hyundai-accent": ("Hyundai Accent", "Hyundai", "sedan", 2.0),
    "2010-hyundai-elantra-2010-senseon-kentla": ("Hyundai Elantra (2010)", "Hyundai", "sedan", 2.0),
    "mecerdes-b-c300": ("Mercedes-Benz saloon", "Mercedes-Benz", "sedan", 0.6),
    "toyota-yaris": ("Toyota Yaris", "Toyota", "hatch", 2.5),
    "2008-toyota-yaris-s": ("Toyota Yaris S (2008)", "Toyota", "hatch", 2.0),
    "hyundai-veloster-turbo-2019": ("Hyundai Veloster Turbo (2019)", "Hyundai", "hatch", 0.5),
    "honda-crv-2013": ("Honda CR-V (2013)", "Honda", "suv", 2.0),
    "honda-cr-v-touring-hybrid": ("Honda CR-V Touring Hybrid (2021)", "Honda", "suv", 1.0),
    "hyundai-ix35-tucson": ("Hyundai ix35 (Tucson)", "Hyundai", "suv", 2.0),
    "2015-hyundai-tucson": ("Hyundai Tucson (2015)", "Hyundai", "suv", 2.0),
    "2016-toyota-rav-4": ("Toyota RAV4 (2016)", "Toyota", "suv", 2.5),
    "2017-toyota-voxy-gr-s": ("Toyota Voxy GR-S (2017)", "Toyota", "suv", 1.0),
    "2015-audi-q7": ("Audi Q7 (2015)", "Audi", "suv", 0.5),
    "mercedes-benz-g-class-w263": ("Mercedes-Benz G-Class", "Mercedes-Benz", "suv", 0.3),
    "nissan-frontier-pickup-truck-2004": ("Nissan Frontier (2004)", "Nissan", "pickup", 1.5),
    "toyota-hilux-002-glb": ("Toyota Hilux (2021)", "Toyota", "pickup", 2.5),
    "tesla-cybertruck": ("Tesla Cybertruck", "Tesla", "pickup", 0.2),
    "low-poly-2013-toyota-hiace": ("Toyota HiAce (2013)", "Toyota", "trotro", 1.5),
    "mercedes-sprinter-passenger": ("Mercedes-Benz Sprinter passenger van", "Mercedes-Benz", "trotro", 1.0),
    "mercedes-sprinter-dhl": ("Mercedes-Benz Sprinter (DHL)", "Mercedes-Benz", "truck", 0.6),
}


def removed_ids() -> set[str]:
    try:
        return {c["id"] for c in json.loads((REMOVED / "removed.json").read_text())["cars"]}
    except (OSError, ValueError, KeyError):
        return set()


def record(src: Path, cid: str, m: dict, title: str, make: str, role: str, weight: float) -> dict:
    """a converted car (`m`: its entry in `src`/index.json) copied into the catalogue's folder, with its thumbnail; its
    catalogue record"""
    d = OUT / cid
    d.mkdir(parents=True, exist_ok=True)
    for f in m["files"]:
        shutil.copyfile(src / cid / f["file"], d / f["file"])
    # (the sheet's first tile: the source from the front left, 640 x 400)
    sheet = Image.open(src / cid / f"{cid}-sheet.jpg")
    sheet.crop((0, 0, 640, 400)).resize((320, 200), Image.LANCZOS).save(d / f"{cid}.jpg", quality=86)
    cr = m.get("credits") or {}
    lic = cr.get("licence", "")
    print(f"  {cid:30s} {role:6s} {m['size_m'][0]:.2f} m  {[f['triangles'] for f in m['files']]}  {lic[:30]}")
    return {
        "id": cid, "title": title, "make": make, "role": role, "weight": weight,
        "size": m["size_m"], "levels": m["files"], "thumb": f"{cid}/{cid}.jpg",
        "credits": {"author": cr.get("author", ""), "licence": lic, "source": cr.get("source", ""), "from": m.get("from", "")},
        "cc": lic.startswith("CC-BY") and "NC" not in lic,
        "warnings": m.get("warnings", []),
    }


def main() -> None:
    index = json.loads((SRC / "index.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    cat = OUT / "cars.json"
    old = json.loads(cat.read_text())["cars"] if cat.exists() else []
    skip = removed_ids()
    cars = []
    for cid, m in sorted(index["models"].items()):
        if "files" not in m or cid not in CARS or cid in skip:
            continue
        cars.append(record(SRC, cid, m, *CARS[cid]))
    # (the cars added from the editor, as they are)
    known = {c["id"] for c in cars}
    cars += [c for c in old if c["id"] not in CARS and c["id"] not in known and c["id"] not in skip]
    cat.write_text(json.dumps({"v": 1, "cars": cars}, indent=1))
    print(f"{len(cars)} cars -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
