"""One car packed as the game would have it, from the editor's edits as they are (saved or not), into a file of its own
the game never reads (Kobina, 12 Nov 2026: "I want a way to see the door trim panel before it's packed"): the door
cards turned to trim, the seals between a door's skin and its lining, the cut, all by tools/npc/carpack.py itself.

    cd pipeline && uv run python ../tools/npc/carpreview.py <car id> <edits.json> <out.bin>

<edits.json> is the cars' edits as the editor holds them ({"<id>:<kind>": value}, world.json's settings.cars). <out.bin>
is the near level in vehicles0c.bin's vertex format (pack_models.py `put`, the near level of a converted car), and
<out.bin>.json says how to read it: {nv, ni, v, i, i32, panels, seals}. Run by the dev server (tools/vite.world.ts
POST /__carpreview); nothing under public/ is written."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import carpack  # noqa: E402
import pack_models as pm  # noqa: E402


def near_bytes(d: dict) -> tuple[bytes, dict]:
    """a converted car's near level as pack_models.put writes it (the first level, `conv`): its bytes and its record"""
    pos, nrm, uv, part, idx, col, ao, wheel, pan = d["pos"], d["nrm"], d["uv"], d["part"], d["idx"], d["col"], d["ao"], d["wheel"], d.get("pan")
    v = np.zeros(len(pos), np.dtype([("p", "<f4", 3), ("n", "i1", 3), ("part", "u1"), ("c", "u1", 3), ("ao", "u1"), ("uv", "<u2", 2)]))
    part = part.astype(np.uint8)
    part = np.where(wheel > 0, part | 128 | ((np.maximum(wheel, 1) - 1) << 5), part).astype(np.uint8)
    ao = ao.astype(np.uint8)
    if pan is not None:
        on = (wheel == 0) & (pan > 0)
        part = np.where(on, part | ((pan & 3) << 5), part).astype(np.uint8)
        ao = np.where(on, (ao & 254) | (pan >> 2), ao).astype(np.uint8)
    v["p"], v["n"], v["part"], v["c"], v["ao"] = pos, np.round(np.clip(nrm, -1, 1) * 127), part, col, ao
    v["uv"] = np.round(np.clip(uv, 0, 1) * 65535)
    wide = len(pos) >= 65536
    out = v.tobytes()
    rec = {"nv": len(pos), "ni": len(idx), "v": 0, "i": len(out)} | ({"i32": 1} if wide else {})
    return out + idx.astype("<u4" if wide else "<u2").tobytes(), rec


def main() -> None:
    cid, edits_path, out_path = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    # (--nobox: the doors as before they were closed into boxes, for comparing)
    carpack.DOOR_BOX = "--nobox" not in sys.argv
    # (the edits as the editor has them, in place of world.json's)
    carpack._edits = {}
    for k, val in json.loads(edits_path.read_text()).items():
        c, _, kind = k.rpartition(":")
        carpack._edits.setdefault(c, {})[kind] = val
    rec = next((r for r in json.loads((carpack.CARS / "cars.json").read_text())["cars"] if r["id"] == cid), None)
    if rec is None:
        raise SystemExit(f"{cid}: not in the catalogue")
    src = Image.open(pm.SB / "public/assets/city/tex/vehicles_atlas2.webp").convert("RGB")
    _, flat = pm.build_atlas(src)
    p = carpack.pack(rec, {"white": pm.A_WHITE, "tile": pm.A_TILE, "flat": flat["white"], "police": pm.A_POLICE, "moto": pm.A_MOTO, "flat_moto": flat["moto"]})
    if p is None:
        raise SystemExit(f"{cid}: could not be packed")
    data, lod = near_bytes(p["levels"][0])
    tmp = out_path.with_suffix(".tmp")
    tmp.write_bytes(data)
    tmp.replace(out_path)
    out_path.with_name(out_path.name + ".json").write_text(json.dumps(lod | ({"panels": p["panels"]} if p.get("panels") else {})))
    print(f"{cid}: previewed, {lod['nv']} vertices, {lod['ni'] // 3} triangles", file=sys.stderr)


if __name__ == "__main__":
    main()
