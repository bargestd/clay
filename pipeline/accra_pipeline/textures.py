"""Road material texture arrays: CC0 ambientCG scans -> public/textures/roads_{albedo,normal,orm}.ktx2 (2D arrays,
mipmapped: albedo 1K UASTC+RDO, normals 512 UASTC, AO/roughness 512 ETC1S). Layer order is mirrored in src/render/roadMaterial.ts (ROAD_LAYERS).

Run with Pillow available:  uv run --with pillow python -m accra_pipeline.textures
"""
from __future__ import annotations

import glob
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from .fetch import CACHE, ROOT as PIPE_ROOT

SRC = CACHE / "textures" / "ambientcg"
WORK = CACHE / "textures" / "work"
OUT = PIPE_ROOT.parent / "public" / "textures"
BASISU = CACHE / "tools" / "basis_universal" / "bin" / "basisu"
SIZE = 1024

# (layer name, ambientCG asset, colour transform)
LAYERS = [
    ("asphalt", "Road012A", None),
    ("asphalt_worn", "Road013A", None),
    ("asphalt_light", "Asphalt031", None),
    ("concrete", "Concrete048", None),
    ("concrete_old", "Concrete044D", None),
    ("pavers", "PavingStones128", None),
    ("laterite", "Ground109", "laterite"),
    ("gravel", "Gravel022", None),
    ("concrete_clean", "Concrete034", None),
]


def laterite(rgb: np.ndarray) -> np.ndarray:
    """Remap a brown dirt scan onto Accra's laterite: luminance drives a red-brown -> orange-tan gradient
    (dry-season street colour from the M4 reference pass), keeping the scan's detail."""
    lum = (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]) / 255.0
    lo, hi = lum.mean() - 2.2 * lum.std(), lum.mean() + 2.2 * lum.std()
    t = np.clip((lum - lo) / (hi - lo), 0, 1)[..., None]
    dark = np.array([118, 62, 38], np.float32)
    mid = np.array([176, 104, 64], np.float32)
    light = np.array([214, 162, 112], np.float32)
    out = np.where(t < 0.55, dark + (mid - dark) * (t / 0.55), mid + (light - mid) * ((t - 0.55) / 0.45))
    return np.clip(out, 0, 255).astype(np.uint8)


def load(asset: str, kind: str, mode: str) -> Image.Image:
    f = glob.glob(str(SRC / asset / f"*_{kind}.jpg"))
    if not f:
        raise FileNotFoundError(f"{asset} {kind}")
    im = Image.open(f[0]).convert(mode)
    return im.resize((SIZE, SIZE), Image.LANCZOS) if im.size != (SIZE, SIZE) else im


def run() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    albedo, normal, orm = [], [], []
    for name, asset, xf in LAYERS:
        c = np.asarray(load(asset, "Color", "RGB"))
        if xf == "laterite":
            c = laterite(c)
        n = load(asset, "NormalGL", "RGB")
        r = np.asarray(load(asset, "Roughness", "L"))
        try:
            ao = np.asarray(load(asset, "AmbientOcclusion", "L"))
        except FileNotFoundError:
            ao = np.full_like(r, 255)
        o = np.stack([ao, r, np.zeros_like(r)], axis=-1)
        half = (SIZE // 2, SIZE // 2)
        for lst, img, tag in ((albedo, Image.fromarray(c), "albedo"), (normal, n.resize(half, Image.LANCZOS), "normal"),
                              (orm, Image.fromarray(o).resize(half, Image.LANCZOS), "orm")):
            p = WORK / f"{name}_{tag}.png"
            img.save(p)
            lst.append(p)
        print(f"  {name}: {asset}", file=sys.stderr)
    sizes = {}
    # albedo 1K UASTC with strong RDO, and an ETC1S albedo (the default on Low-High: M4 A/B, docs/PROGRESS.md);
    # normals 512 UASTC; AO/roughness 512 ETC1S (size-first, M4 perf pass)
    UASTC = ["-uastc", "-uastc_level", "2"]
    for tag, files, flags in (("albedo", albedo, UASTC + ["-uastc_rdo_l", "5", "-srgb"]),
                              ("albedo_etc1s", albedo, ["-q", "255", "-srgb"]),
                              ("normal", normal, UASTC + ["-uastc_rdo_l", "3", "-linear", "-normal_map"]),
                              ("orm", orm, ["-q", "220", "-linear"])):
        out = OUT / f"roads_{tag}.ktx2"
        cmd = [str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", *flags, "-output_file", str(out), *map(str, files)]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        sizes[tag] = out.stat().st_size
        print(f"  roads_{tag}.ktx2: {sizes[tag] / 1e6:.2f} MB", file=sys.stderr)
    (OUT / "roads.json").write_text(json.dumps({"layers": [n for n, _, _ in LAYERS], "size": SIZE,
                                                "source": {n: f"ambientCG {a} (CC0)" for n, a, _ in LAYERS},
                                                "bytes": sizes}, indent=1))


if __name__ == "__main__":
    run()
