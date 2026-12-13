"""Pictures of the Rust bake (wasm/accra-human/examples/bake_sheet.rs), so the age model, the height z-score and
identity across age are seen, not only measured.

    node tools/py.mjs tools/human/bake_sheet.py

Runs the example (cargo, --locked --release), reads its positions and writes docs/adam/phase-2/bake.png:
  row 1  one identity (a blend of two placeholder presets) from newborn to 90, at true scale
  row 2  build and height at 30, from the side: z -3 / 0 / +3, weight, muscle, body fat, heavy and lean, proportions
         balance, breast size
  rows 3-4  the heads of two identities at 2.5, 8, 15, 40 and 80, each framed to its own head; then the measurement
            rings and points on a female and a male at 30
"""
from __future__ import annotations

import json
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
OUT = ROOT / "docs/adam/phase-2"
TMP = ROOT / ".cache/human/bake-sheet.bin"


def main() -> None:
    TMP.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["cargo", "run", "-q", "--example", "bake_sheet", "--locked", "--release", "--", str(TMP)], cwd=CRATE,
                   check=True, stdin=subprocess.DEVNULL)
    raw = TMP.read_bytes()
    count, n = struct.unpack_from("<II", raw, 0)
    p = 8
    items = []
    for _ in range(count):
        (ln,) = struct.unpack_from("<I", raw, p); p += 4
        label = raw[p:p + ln].decode(); p += ln
        (group,) = struct.unpack_from("<I", raw, p); p += 4
        pos = np.frombuffer(raw, "<f4", 3 * n, p).reshape(n, 3).astype(np.float64); p += 12 * n
        items.append((label, group, pos))
    faces = read_base(PACK / "base.bin")["faces"]
    cal = json.loads((PACK / "calibration.json").read_text())["landmarks"]
    crown, menton = cal["crown"], cal["menton"]

    imgs, numbers = [], []
    for g in (0, 1):
        row = [(lb, pos) for lb, gg, pos in items if gg == g]
        allp = np.concatenate([pos for _, pos in row])
        box = (allp.min(0) - 0.04, allp.max(0) + 0.04)
        for lb, pos in row:
            st = pos[:, 1].max() - pos[:, 1].min()
            numbers.append({"label": lb, "statureM": round(float(st), 4),
                            "headsTall": round(float(st / (pos[crown, 1] - pos[menton, 1])), 3)})
            imgs.append(render(pos, faces, "front" if g == 0 else "left", 220, frame=box, label=f"{lb} {st * 100:.1f}cm"))
    heads = [(lb, pos) for lb, gg, pos in items if gg == 2]
    for lb, pos in heads:
        c, m = pos[crown], pos[menton]
        h = c[1] - m[1]
        box = (np.array([-0.75 * h, m[1] - 0.25 * h, c[2] - 0.9 * h]), np.array([0.75 * h, c[1] + 0.08 * h, c[2] + 0.7 * h]))
        imgs.append(render(pos, faces, "34", 220, frame=box, label=f"{lb} head {h * 100:.1f}cm"))
    meas = json.loads((PACK / "measures.json").read_text())
    for lb, gg, pos in items:
        if gg != 3:
            continue
        dots = [pos[a] + t * (pos[b] - pos[a]) for r in meas["rings"].values() for a, b, t in r["edges"]]
        marks = [pos[v].mean(0) for v in ([meas["points"][k] for k in meas["points"]])]
        lo, hi = pos.min(0) - 0.04, pos.max(0) + 0.04
        for view in ("front", "left"):
            imgs.append(render(pos, faces, view, 220, frame=(lo, hi), dots=dots, marks=marks, label=f"{lb} rings ({view})"))
    sheet(imgs, 10, "the Rust bake: one identity across age (true scale); build and height at 30 (side); two identities' "
                    "heads across age (each framed to its head); measurement rings (blue) and points (red) at 30").save(OUT / "bake.png")
    (OUT / "bake.json").write_text(json.dumps(numbers, indent=1) + "\n")
    for x in numbers:
        print(x)


if __name__ == "__main__":
    main()
