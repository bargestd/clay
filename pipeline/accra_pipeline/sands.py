"""The beach's sand scans, for the terrain's sand kinds (src/render/shore/sandGlsl.ts; Kobina, 22 Dec 2026: "not real PBR
beach sand texture ... I want sand varieties"; docs/research/sea-shore/02-sand-and-wet-shore.md).

Three scans, and the two beach sands the ground had, as one texture layer each: slope in R and G, height in B, lightness in A (the root of its light over its
mean, 0.5 at the mean), so a sand is one read, and its colour is the beach's own times that lightness and the kind's tint.
They follow the ground's twelve normal layers in a file of their own, ground_normal_sand.ktx2, loaded in place of
ground_normal.ktx2 only where Quality.sandKinds is on: the twelve layers' pictures are the ones textures.py last made
(pipeline/cache/textures/work), untouched, and the colour and ORM arrays are not rebuilt (ETC1S shares one codebook
across an array: a layer added there changes the others).

What is taken out of each scan first (CLAUDE.md, no texture is ever seen repeating): Ground080's black specks,
damp_beach_sand_02's dark stains and its holes, and every scan's light and shade at the scale of its own tile.

  cd pipeline && uv run --with pillow python -m accra_pipeline.sands [--sheet out.jpg]      (TEXTURES_OUT: a staging folder)
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from . import textures as T

P2 = T.PH.parent / "polyhaven2k"
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
N = 512
# layer, its folder and files' stem, the maps' suffixes
SCANS = [
    ("trodden", T.SRC / "Ground080", "Ground080_1K-JPG", ("Color", "NormalGL", "Displacement")),
    ("loose", P2 / "sand_03", "sand_03", ("diff", "nor_gl", "disp")),
    ("damp", P2 / "damp_beach_sand_02", "damp_beach_sand_02", ("diff", "nor_gl", "disp")),
]
# the ground's own dense sand and washed sand, after them
KEPT = [("packed", "sand"), ("wash", "sand_wet")]


def blur(v: np.ndarray, px: float) -> np.ndarray:
    """a Gaussian, wrapped as the tile repeats"""
    fy, fx = np.fft.fftfreq(v.shape[0])[:, None], np.fft.fftfreq(v.shape[1])[None, :]
    return np.real(np.fft.ifft2(np.fft.fft2(v) * np.exp(-2.0 * (np.pi * px) ** 2 * (fx * fx + fy * fy)))).astype(np.float32)


def maps(folder: Path, stem: str, kinds: tuple) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """a scan's light (linear), slope (x, y of its normal) and height, 1024 texels a side"""
    suf = "_2k" if "polyhaven2k" in str(folder) else ""
    im = [Image.open(folder / f"{stem}_{k}{suf}.jpg") for k in kinds]
    c = np.asarray(im[0].convert("RGB").resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) @ LUM
    n = np.asarray(im[1].convert("RGB").resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255 * 2 - 1
    d = im[2]
    d = np.asarray(d if d.mode.startswith("I") else d.convert("L")).astype(np.float32)
    d = np.asarray(Image.fromarray(d).resize((1024, 1024), Image.LANCZOS))
    return lin, n[..., :2], d


def fill(vs: list[np.ndarray], mask: np.ndarray, grow: int, soft: float) -> list[np.ndarray]:
    """a scan's marks (`mask`) taken from clean places of itself: each patch from the shift, of those tried, whose place
    has the fewest marks and the nearest tone, feathered over `soft` px (textures.py uncrack's way, for any maps)"""
    from scipy import ndimage as nd
    H, W = mask.shape
    M = nd.binary_dilation(mask, structure=np.ones((3, 3)), iterations=grow)
    a = np.clip(1.0 - nd.distance_transform_edt(~M) / soft, 0.0, 1.0)
    cands = [(int(round(R * np.cos(t))), int(round(R * np.sin(t)))) for R in (60, 110, 170, 250, 340, 430)
             for t in np.linspace(0, 2 * np.pi, 20, endpoint=False)]
    tone = blur(vs[0], 20)
    out = [v.copy() for v in vs]
    lab, _ = nd.label(a > 0, structure=np.ones((3, 3)))
    for i, o in enumerate(nd.find_objects(lab)):
        ys, xs = np.nonzero(lab[o] == i + 1)
        ys, xs = ys + o[0].start, xs + o[1].start
        ref = float(np.median(vs[0]))
        s = min(cands, key=lambda c: M[(ys + c[1]) % H, (xs + c[0]) % W].mean() * 10
                + float(np.abs(tone[(ys + c[1]) % H, (xs + c[0]) % W] - ref).mean()) / ref)
        sy, sx, k = (ys + s[1]) % H, (xs + s[0]) % W, a[ys, xs]
        for v, d in zip(vs, out):
            kk = k[:, None] if v.ndim == 3 else k
            d[ys, xs] = v[ys, xs] * (1 - kk) + v[sy, sx] * kk
    return out


def layer(name: str, folder: Path, stem: str, kinds: tuple) -> np.ndarray:
    lin, xy, h = maps(folder, stem, kinds)
    # the heights' lean and swell at the tile's scale out (a print's depth is about its own ground)
    h = h - 0.85 * blur(h, 130)
    note = ""
    if name == "trodden":
        # (black specks a few texels across, bits of shell and weed that a cell's turn would set out in one pattern:
        # out of the colour; the relief has none of them)
        m = lin < 0.6 * blur(lin, 12)
        lin, = fill([lin], m, 2, 4.0)
        note = f"specks {m.mean() * 100:.2f} %"
    if name == "damp":
        # (its stains, a hand to an arm across, are the wet's own, which the shader draws where the water was; its holes,
        # crabs' and air's, stood in the same pattern in every cell)
        m = blur(lin, 10) < 0.9 * np.median(blur(lin, 10))
        d = blur(h, 2.5) - blur(h, 30)
        sd = 1.4826 * float(np.median(np.abs(d - np.median(d))))
        pits = np.abs(d) > 4.5 * sd
        note = f"stains {m.mean() * 100:.1f} %, holes {pits.mean() * 100:.2f} %"
        lin, xy, h = fill([lin, xy, h], m | pits, 7, 12.0)
    # the light and shade at the tile's own scale: gone, but a tenth of it (its grain stays)
    for px, keep in ((90.0, 0.1), (24.0, 0.45)):
        lin = lin * (lin.mean() / np.maximum(blur(lin, px), 1e-4)) ** (1 - keep)
    xy = xy - xy.reshape(-1, 2).mean(0)
    return pack(name, stem, lin, xy, h, note)


def kept(name: str, of: str) -> np.ndarray:
    """one of the ground's own scans, as textures.py last made it, in the sands' form: its height and its lightness with
    its slope, so a kind of sand is one read"""
    im = lambda tag: np.asarray(Image.open(T.WORK / f"ground_{of}_{tag}.png").convert("RGB")).astype(np.float64) / 255
    a = im("albedo")
    a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722])
    n, h = im("normal")[..., :2] * 2 - 1, im("orm")[..., 2]
    k = a.shape[0] / 1024
    for px, keep in ((90.0 * k, 0.1), (24.0 * k, 0.45)):
        a = a * (a.mean() / np.maximum(blur(a, px), 1e-4)) ** (1 - keep)
    return pack(name, of, a, n - n.reshape(-1, 2).mean(0), h - 0.85 * blur(h, 130 * k), "")


def pack(name: str, stem: str, lin: np.ndarray, xy: np.ndarray, h: np.ndarray, note: str) -> np.ndarray:
    """slope (r, g), height (b), lightness (a). The scans' normals have their green up the picture; the picture's rows run
    north on the ground (row 0 at v = 0), so it is turned over here: a print is lit as the hollow it is"""
    xy = xy * np.array([1.0, -1.0])
    half = lambda v: np.asarray(Image.fromarray(v.astype(np.float32)).resize((N, N), Image.BOX))
    lin, h, x, y = half(lin), half(h), half(xy[..., 0]), half(xy[..., 1])
    lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    b = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    a = np.clip(np.sqrt(lin / lin.mean()) * 0.5, 0, 1)
    print(f"  {name}: {stem}; slope sd {np.std(x):.3f} {np.std(y):.3f}, height mean {b.mean():.2f}, lightness {np.percentile(a, 1) * 2:.2f} .. {np.percentile(a, 99) * 2:.2f} {note}", file=sys.stderr)
    return (np.dstack([x * 0.5 + 0.5, y * 0.5 + 0.5, b, a]) * 255 + 0.5).clip(0, 255).astype(np.uint8)


def run() -> None:
    T.WORK.mkdir(parents=True, exist_ok=True)
    T.OUT.mkdir(parents=True, exist_ok=True)
    out = []
    for name, folder, stem, kinds in SCANS:
        p = T.WORK / f"sand_{name}_nl.png"
        Image.fromarray(layer(name, folder, stem, kinds)).save(p)
        out.append(p)
    for name, of in KEPT:
        p = T.WORK / f"sand_{name}_nl.png"
        Image.fromarray(kept(name, of)).save(p)
        out.append(p)
    base = [T.WORK / f"ground_{n}_normal.png" for n, _, _ in T.GROUND]
    miss = [p.name for p in base if not p.exists()]
    if miss:
        raise SystemExit(f"the ground's own normal pictures are not there (textures.py makes them): {miss}")
    f = T.OUT / "ground_normal_sand.ktx2"
    subprocess.run([str(T.BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", "-uastc", "-uastc_level", "2", "-uastc_rdo_l", "3", "-linear", "-normal_map",
                    "-output_file", str(f), *map(str, base + out)], check=True, stdout=subprocess.DEVNULL)
    print(f"  {f.name}: {f.stat().st_size / 1e6:.2f} MB, {len(base) + len(out)} layers", file=sys.stderr)
    if "--sheet" in sys.argv:
        ims = [np.asarray(Image.open(p)) for p in out]
        row = [np.hstack([i[..., :3], np.repeat(i[..., 2:3], 3, 2), np.repeat(i[..., 3:4], 3, 2)]) for i in ims]
        Image.fromarray(np.vstack(row)).save(sys.argv[sys.argv.index("--sheet") + 1], quality=90)


if __name__ == "__main__":
    run()
