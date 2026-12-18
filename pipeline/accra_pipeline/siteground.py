"""The colour of the bare ground beside a spot, for a site's grass deleted in the editor (Kobina, 17 Dec 2026: bare
earth, "apply on site rebuild", the colour of the ground beside it).

The terrain draws its ground, near the camera, in the colour of the city photographed with its roofs and roads taken
out (ground.py macro_ground, 10 m pixels), graded in the shader (src/render/terrain.ts: saturation 1.2, a warm balance,
blue held under 0.65 of green). Here, for each point: the median, in linear terms, of that picture's pixels 10 to 50 m
from it whose ground class is not green (grass, leaves) nor water (under roofs and roads the picture is already the ground
beside them, inpainted), graded the same way, as the
sRGB colour a site's material takes (blender/lib/accra.py bare_grass, finish soil). The grass itself is not looked at:
its own pixels are green.

    echo '{"points": [[x, y], ...]}' | uv run python -m accra_pipeline.siteground
prints `siteground {"colours": ["#rrggbb", ...], "cells": [n, ...]}` (n the pixels the median took; none: the city's
dry-season grey-brown).
"""
from __future__ import annotations

import json
import sys

import numpy as np

from .fetch import CACHE

STAGE = CACHE / "stage"

GREEN = (2, 3, 9)        # grass, leaves, water: not the ground beside
R0, R1 = 10.0, 50.0
SAT, WARM, BG = 1.2, np.array([1.0, 0.99, 0.84]), 0.65
FALLBACK = "#84745f"            # (ground.py's target, the median land colour: 132, 116, 100)


def lin(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def colours(points: list[list[float]]) -> tuple[list[str], list[int]]:
    from PIL import Image
    g = np.load(STAGE / "ground.npz")
    packed, res, (x0, y0, x1, y1) = g["ground"], float(g["res"]), [float(v) for v in g["bounds"]]
    img = Image.open(STAGE / "ground" / "macro_ground.png")
    h, w = packed.shape
    out, cells = [], []
    k = int(np.ceil(R1 / res))
    for p in points:
        x, y = float(p[0]), float(p[1])
        ci, cj = int((x - x0) / res), int((y1 - y) / res)
        i0, i1, j0, j1 = max(ci - k, 0), min(ci + k + 1, w), max(cj - k, 0), min(cj + k + 1, h)
        if i0 >= i1 or j0 >= j1:
            out.append(FALLBACK); cells.append(0); continue
        jj, ii = np.mgrid[j0:j1, i0:i1]
        d = np.hypot(x0 + (ii + 0.5) * res - x, y1 - (jj + 0.5) * res - y)
        win = packed[j0:j1, i0:i1]
        keep = (d >= R0) & (d <= R1) & ~np.isin(win & 15, GREEN)
        if keep.sum() < 4:
            out.append(FALLBACK); cells.append(int(keep.sum())); continue
        rgb = np.asarray(img.crop((i0, j0, i1, j1)), np.float32)[keep] / 255.0
        c = np.median(lin(rgb), axis=0)
        lum = float(c @ np.array([0.2126, 0.7152, 0.0722]))
        c = np.maximum(lum + (c - lum) * SAT, 0.0) * WARM
        c[2] = min(c[2], c[1] * BG)
        s = np.round(srgb(c) * 255).astype(int)
        out.append("#%02x%02x%02x" % tuple(s)); cells.append(int(keep.sum()))
    return out, cells


def main() -> None:
    q = json.loads(sys.stdin.read() or "{}")
    c, n = colours(q.get("points", []))
    print("siteground " + json.dumps({"colours": c, "cells": n}))


if __name__ == "__main__":
    main()
