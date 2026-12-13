"""Pictures of the rig (wasm/accra-human/examples/rig_sheet.rs): the street skeleton on bodies as morphed and posed
into the street rig's rest, across age and build, the folded skin, and the shoulders up close.

    node tools/py.mjs tools/human/rig_sheet.py

Writes docs/adam/phase-3/rig.png.
"""
from __future__ import annotations

import struct
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402

from hbas import read_base  # noqa: E402
from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CRATE = ROOT / "wasm/accra-human"
PACK = ROOT / "public/data/v1/npc/human"
OUT = ROOT / "docs/adam/phase-3"
TMP = ROOT / ".cache/human/rig-sheet.bin"


def main() -> None:
    TMP.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["cargo", "run", "-q", "--example", "rig_sheet", "--locked", "--release", "--", str(TMP)], cwd=CRATE,
                   check=True, stdin=subprocess.DEVNULL)
    raw = TMP.read_bytes()
    count, n, nb = struct.unpack_from("<III", raw, 0)
    p = 12
    dom = np.frombuffer(raw, np.uint8, n, p).astype(int)
    p += n + (-n % 4)
    items = []
    for _ in range(count):
        (ln,) = struct.unpack_from("<I", raw, p)
        p += 4
        label = raw[p:p + ln].decode()
        p += ln
        arrs = []
        for size in (3 * n, 3 * nb, 3 * n, 3 * nb):
            arrs.append(np.frombuffer(raw, "<f4", size, p).reshape(-1, 3).astype(float))
            p += 4 * size
        items.append((label, *arrs))
    faces = read_base(PACK / "base.bin")["faces"]
    imgs = []
    # row 1: an adult as morphed and in the rest, front and side; the street joints in red
    for label, a, ja, s, js in items[:2]:
        imgs.append(render(a, faces, "front", 360, label=f"{label}: as morphed", marks=list(ja[:17])))
        imgs.append(render(s, faces, "front", 360, label=f"{label}: street rest", marks=list(js[:17])))
        imgs.append(render(s, faces, "left", 360, label=f"{label}: street rest, side", marks=list(js[:17])))
    # row 2: ages and builds in the rest, at one scale
    lo = np.array([-0.5, 0.0, -0.4]); hi = np.array([0.5, 1.95, 0.4])
    for label, a, ja, s, js in items[2:]:
        imgs.append(render(s, faces, "front", 360, label=label, frame=(lo, hi), marks=list(js[:17])))
    # row 3: the folded skin's heaviest bone, and the shoulders up close
    female = items[0]
    vals = (dom % 18) / 17.0
    imgs.append(render(female[3], faces, "front", 360, values=vals, label="heaviest street bone"))
    imgs.append(render(female[3], faces, "back", 360, values=vals, label="heaviest street bone, back"))
    for label, a, ja, s, js in (items[0], items[1], items[6]):
        sh = js[5]
        box = (sh - np.array([0.18, 0.2, 0.15]), sh + np.array([0.12, 0.12, 0.15]))
        imgs.append(render(s, faces, "front", 360, frame=box, label=f"{label}: left shoulder", wire=True))
    OUT.mkdir(parents=True, exist_ok=True)
    out = sheet(imgs, 7, "Adam Phase 3: the street skeleton, the street rest, the folded skin")
    out.save(OUT / "rig.png")
    print(OUT / "rig.png", out.size)


if __name__ == "__main__":
    main()
