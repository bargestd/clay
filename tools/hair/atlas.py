"""His strand atlas (tools/hair/vendor/public/textures: hair_mask.png, R alpha, G root to tip, B a strand's own number;
hair_flow.png, RG the strand's direction in the card, B occlusion; 2048 square each) at the size the street draws it:
the coarsest level of detail, a head of a few hundred pixels at the nearest, so 1024 square holds every texel the
screen asks for. One RGBA lossless WebP for the game (public/data/v1/npc/hair_atlas.webp): R alpha, G the strand's
number, B and A its direction (the root-to-tip channel is the vertices' own, hData.x, and the occlusion the
vertices' too: src/hair/street.ts).

    cd pipeline && uv run python ../tools/hair/atlas.py
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
SRC = HERE / "vendor" / "public" / "textures"
OUT = HERE.parent.parent / "public" / "data" / "v1" / "npc" / "hair_atlas.webp"
SIZE = 1024


def half(a: np.ndarray, n: int) -> np.ndarray:
    """box-filtered down to n square (an average of each block: alpha and directions averaged, as mipmaps are)"""
    k = a.shape[0] // n
    return a.reshape(n, k, n, k, -1).mean((1, 3))


def main() -> None:
    mask = np.asarray(Image.open(SRC / "hair_mask.png").convert("RGB"), np.float32)
    flow = np.asarray(Image.open(SRC / "hair_flow.png").convert("RGB"), np.float32)
    m, f = half(mask, SIZE), half(flow, SIZE)
    out = np.stack([m[..., 0], m[..., 2], f[..., 0], f[..., 1]], -1)
    Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), "RGBA").save(OUT, lossless=True, quality=100, method=6, exact=True)
    print(f"{OUT.relative_to(HERE.parent.parent)}: {OUT.stat().st_size / 1024:.0f} kB")


if __name__ == "__main__":
    main()
