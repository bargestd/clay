"""A rebuilt car (blender/cars/fit_car.py) laid on its reference (tools/models/carref.py): from the side, from above,
from the front and from behind, the reference in grey, the rebuild over it in red at half strength and its outline in
blue, with how much of each outline the other covers (intersection over union of the two silhouettes).

    cd pipeline && uv run python ../tools/models/fitcheck.py <id> [--level=0]

Writes models/fit/<id>/fit[-l<level>].jpg.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
FIT = ROOT / "models" / "fit"
S = 200                                                          # pixels a metre


def mask(P, T, a, b, box, size) -> Image.Image:
    im = Image.new("L", size, 0)
    d = ImageDraw.Draw(im)
    (u0, v0) = box
    for t in T:
        d.polygon([((P[v, a] - u0) * S, size[1] - (P[v, b] - v0) * S) for v in t], fill=255)
    return im


def main() -> None:
    cid = next(a for a in sys.argv[1:] if not a.startswith("--"))
    level = int(next((a.split("=")[1] for a in sys.argv[1:] if a.startswith("--level=")), 0))
    ref = np.load(FIT / cid / "ref.npz")
    built = np.load(FIT / cid / ("built.npz" if level == 0 else f"built-l{level}.npz"))
    rP, rT = ref["P"], ref["T"]
    bP, bT = built["P"], built["T"]
    lo = np.minimum(rP.min(0), bP.min(0)) - 0.05
    hi = np.maximum(rP.max(0), bP.max(0)) + 0.05
    views = [("side", 0, 2, None), ("top", 0, 1, None), ("front", 1, 2, 1), ("rear", 1, 2, -1)]
    tiles, notes = [], []
    for name, a, b, end in views:
        size = (int((hi[a] - lo[a]) * S), int((hi[b] - lo[b]) * S))
        sel_r, sel_b = rT, bT
        if end:
            # the half of the car nearer that end only (a silhouette from the front is the whole car's otherwise)
            sel_r = rT[(rP[rT].mean(1)[:, 0] * end) > 0]
            sel_b = bT[(bP[bT].mean(1)[:, 0] * end) > 0]
        mr = mask(rP, sel_r, a, b, (lo[a], lo[b]), size)
        mb = mask(bP, sel_b, a, b, (lo[a], lo[b]), size)
        r, bb = np.asarray(mr) > 0, np.asarray(mb) > 0
        iou = (r & bb).sum() / max((r | bb).sum(), 1)
        out = Image.new("RGB", size, (245, 245, 240))
        out.paste((150, 150, 150), mask=mr)
        red = Image.new("RGB", size, (230, 40, 30))
        out = Image.composite(Image.blend(out, red, 0.45), out, mb)
        edge = ImageChops.subtract(mb, mb.filter(ImageFilter.MinFilter(3)))
        out.paste((20, 60, 230), mask=edge)
        ImageDraw.Draw(out).text((6, 6), f"{name}: IoU {iou:.3f}", fill=(0, 0, 0))
        tiles.append(out)
        notes.append(f"{name} {iou:.3f}")
    W = sum(t.width for t in tiles) + 12 * len(tiles)
    sheet = Image.new("RGB", (W, max(t.height for t in tiles)), (255, 255, 255))
    x = 0
    for t in tiles:
        sheet.paste(t, (x, 0)); x += t.width + 12
    path = FIT / cid / ("fit.jpg" if level == 0 else f"fit-l{level}.jpg")
    sheet.save(path, quality=88)
    print(f"{cid} level {level}: IoU " + ", ".join(notes) + f" -> {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
