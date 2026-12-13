"""Range-of-motion pictures (ADR-0003; wasm/accra-human/examples/rom_sheet.rs): the full rig with its twist bones and
correctives at ages 1, 8, 15, 30 and 80, three builds each, through eight hard poses; and one body through the same
poses four ways, close up where each pose strains: the street's own skinning (18 bones, 4 influences), the full rig,
the full rig with its correctives, and dual quaternions (the correctives' reference).

    node tools/py.mjs tools/human/rom_sheet.py

Writes docs/adam/phase-3/rom.png and rom-compare.png.
"""
from __future__ import annotations

import struct
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402

from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CRATE = ROOT / "wasm/accra-human"
OUT = ROOT / "docs/adam/phase-3"
TMP = ROOT / ".cache/human/rom-sheet.bin"
STREET = ["hips", "spine", "chest", "neck", "head", "upperArmL", "forearmL", "handL", "upperArmR", "forearmR", "handR",
          "thighL", "shinL", "footL", "thighR", "shinR", "footR", "prop"]
MODES = ["street (18 bones)", "full rig", "full rig + correctives", "dual quaternions"]
# where each pose is looked at up close: the view, the half size of the box, and the street joint it is centred on
CLOSE = {"arms forward 90": ("left", 0.16, "upperArmL"), "arms up 150": ("front", 0.16, "upperArmL"),
         "elbows 140": ("left", 0.13, "forearmL"), "forearm twist 90": ("left", 0.13, "handL"),
         "squat": ("left", 0.25, "shinL"), "high knee": ("34", 0.22, "thighL"),
         "neck turn 60, nod 30": ("34", 0.14, "neck"), "glute 30, wrists": ("back", 0.2, "thighL")}


def string(raw: bytes, p: int) -> tuple[str, int]:
    (n,) = struct.unpack_from("<I", raw, p)
    return raw[p + 4:p + 4 + n].decode(), p + 4 + n


def main() -> None:
    TMP.parent.mkdir(parents=True, exist_ok=True)
    run = subprocess.run(["cargo", "run", "-q", "--example", "rom_sheet", "--locked", "--release", "--", str(TMP)], cwd=CRATE,
                         check=True, stdin=subprocess.DEVNULL, capture_output=True, text=True)
    print(run.stdout.strip())
    raw = TMP.read_bytes()
    count, n, ni = struct.unpack_from("<III", raw, 0)
    p = 12
    tris = np.frombuffer(raw, "<u4", ni, p).reshape(-1, 3)
    p += 4 * ni
    (npose,) = struct.unpack_from("<I", raw, p)
    p += 4
    poses = []
    for _ in range(npose):
        name, p = string(raw, p)
        focus, p = string(raw, p)
        poses.append((name, focus))
    meshes = []
    for _ in range(count):
        label, p = string(raw, p)
        b, k, mode = struct.unpack_from("<III", raw, p)
        p += 12
        pos = np.frombuffer(raw, "<f4", 3 * n, p).reshape(-1, 3).astype(float)
        p += 12 * n
        joints = np.frombuffer(raw, "<f4", 54, p).reshape(-1, 3).astype(float)
        p += 216
        meshes.append((label, b, k, mode, pos, joints))
    OUT.mkdir(parents=True, exist_ok=True)
    size = 220
    # the ages and builds, with correctives, whole bodies, each at its own scale
    imgs = []
    for label, b, k, mode, pos, joints in meshes:
        if mode != 2:
            continue
        view = "34" if poses[k][0] not in ("squat", "high knee", "glute 30, wrists") else "left"
        imgs.append(render(pos, tris, view, size, label=f"{label}: {poses[k][0]}" if k == 0 else poses[k][0]))
    out = sheet(imgs, len(poses), "Adam Phase 3: range of motion on the full rig (twist bones, correctives); rows: ages 1, 8, 15, 30, 80 at three builds")
    out.save(OUT / "rom.png")
    print(OUT / "rom.png", out.size)
    # one body four ways, close up
    imgs = []
    comp = [m for m in meshes if any(x[1] == m[1] and x[3] != 2 for x in meshes)]
    for k, (name, _) in enumerate(poses):
        view, half, focus = CLOSE[name]
        for mode in range(4):
            label, b, kk, mm, pos, joints = next(m for m in comp if m[2] == k and m[3] == mode)
            c = joints[STREET.index(focus)]
            box = (c - half, c + half)
            imgs.append(render(pos, tris, view, size, frame=box, label=f"{name}: {MODES[mode]}" if mode == 0 else MODES[mode]))
    out = sheet(imgs, 8, f"Adam Phase 3: one body ({comp[0][0]}) four ways, close up where each pose strains")
    out.save(OUT / "rom-compare.png")
    print(OUT / "rom-compare.png", out.size)


if __name__ == "__main__":
    main()
