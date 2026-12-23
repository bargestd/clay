"""The material scans the beach bars are built from (Kobina, 22 Dec 2026: "If the final thing going into game isn't too
big ok"): 21 CC0 sets, ten from Poly Haven at 2K and eleven from ambientCG at 1K, 144 MB in the cache, none of it shipped as
it is (bartex.py lays what the game reads). Each set in a folder of its own, downloaded once.

    python3 -m accra_pipeline.barscans
"""
from __future__ import annotations

import io
import json
import sys
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

from .fetch import CACHE

PH = CACHE / "textures" / "polyhaven2k"
ACG = CACHE / "textures" / "ambientcg"
POLYHAVEN = ["bamboo_wall_02", "bamboo_wall_03", "worn_planks", "teak_veneer", "raw_plank_wall", "wood_table_worn", "weathered_peeling_timber",
             "old_planks_02", "container_side", "rusty_painted_metal"]
AMBIENTCG = ["Bamboo001C", "Wicker010A", "Wicker007B", "Rope001", "Net002A", "Terrazzo009", "Terrazzo016", "Marble016", "Marble012",
             "PaintedWood008B", "PaintedWood009B"]
MAPS = {"Diffuse": "diff", "nor_gl": "nor_gl", "arm": "arm"}


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "accra-flight-pipeline/1.0"}), timeout=300) as r:
        return r.read()


def polyhaven(name: str) -> str:
    d = PH / name
    if all((d / f"{name}_{m}_2k.jpg").exists() for m in MAPS.values()):
        return f"{name}: cached"
    files = json.loads(get(f"https://api.polyhaven.com/files/{name}"))
    d.mkdir(parents=True, exist_ok=True)
    n = 0
    for k, m in MAPS.items():
        b = get(files[k]["2k"]["jpg"]["url"])
        (d / f"{name}_{m}_2k.jpg").write_bytes(b)
        n += len(b)
    return f"{name}: {n / 1e6:.1f} MB"


def ambientcg(name: str) -> str:
    d = ACG / name
    if any(d.glob("*_Color.jpg")):
        return f"{name}: cached"
    b = get(f"https://ambientcg.com/get?file={name}_1K-JPG.zip")
    d.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        for i in z.infolist():
            # (pictures only, under their own names: nothing in the archive chooses where it is written)
            f = i.filename.rsplit("/", 1)[-1]
            if f.lower().endswith((".jpg", ".png")) and f.replace("-", "").replace("_", "").replace(".", "").isalnum() and i.file_size < 40_000_000:
                (d / f).write_bytes(z.read(i))
    return f"{name}: {len(b) / 1e6:.1f} MB"


if __name__ == "__main__":
    with ThreadPoolExecutor(5) as p:
        for r in [*(p.submit(polyhaven, n) for n in POLYHAVEN), *(p.submit(ambientcg, n) for n in AMBIENTCG)]:
            print(r.result(), file=sys.stderr, flush=True)
