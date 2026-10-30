"""Material texture arrays from CC0 scans, ambientCG's and Poly Haven's ("ph:" assets), downloaded on first use:
  roads  -> public/textures/roads_{albedo,albedo_etc1s,normal,orm}.ktx2   (layers: src/render/roadMaterial.ts ROAD_LAYERS)
  ground -> public/textures/ground_{albedo,normal,orm}.ktx2               (layers: ground.py classes, terrainMaterial.ts)
2D arrays, mipmapped: albedo 1K (UASTC+RDO and ETC1S for roads, ETC1S for ground), normals 512 UASTC, AO/roughness
512 ETC1S. The roads' normals carry the scan's height (its displacement map, each layer's own range) in their blue
channel: the road shader rebuilds z from x and y, and steps through the height for the relief of earth and gravel
close up (Kobina, 25 Oct 2026: "they look like flat picture").

Run with Pillow available:  uv run --with pillow python -m accra_pipeline.textures
"""
from __future__ import annotations

import glob
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from .fetch import CACHE, ROOT as PIPE_ROOT

SRC = CACHE / "textures" / "ambientcg"
PH = CACHE / "textures" / "polyhaven"
WORK = CACHE / "textures" / "work"
# (TEXTURES_OUT: a staging folder, to copy from when the shaders that read the new layout land with them)
OUT = Path(os.environ["TEXTURES_OUT"]) if os.environ.get("TEXTURES_OUT") else PIPE_ROOT.parent / "public" / "textures"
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
    # laterite roads, shoulders and grounds: compacted red earth, its grit and ruts (Poly Haven, Rob Tuytel, CC0)
    ("laterite", "ph:red_dirt_mud_01", None),
    ("gravel", "ph:gravel_road", None),
    ("concrete_clean", "Concrete034", None),
    # rough laterite: dry clods, stones and hollows, for the uneven dirt roads (Poly Haven, Rob Tuytel, CC0), its
    # colour remapped to laterite's as the old brown scan's was
    ("laterite_rough", "ph:brown_mud_dry", "laterite"),
    # a railway's ballast: grey gravel stones (Kobina, 30 Oct 2026: "use https://polyhaven.com/a/gravel_stones for the
    # ballast"; Poly Haven, Amal Kumar, CC0, a 2 m scan)
    ("ballast", "ph:gravel_stones", None),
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


# ground layers = ground.py classes 0..8 (9 = water is procedural)
GROUND = [
    ("laterite", "ph:red_mud_stones", None),
    ("earth", "ph:dry_ground_rocks", None),
    ("grass", "Grass004", None),
    ("leaves", "ScatteredLeaves009", None),
    ("sparse", "Ground013", None),
    ("sand", "Ground080", None),
    ("mud", "ph:brown_mud_dry", None),
    ("rock", "Rock062", None),
    ("concrete", "Concrete047A", None),
]


def fetch_asset(asset: str) -> None:
    """Download and unpack an ambientCG 1K JPG set (CC0) unless it is cached."""
    import io
    import urllib.request
    import zipfile
    d = SRC / asset
    if glob.glob(str(d / "*_Color.jpg")):
        return
    url = f"https://ambientcg.com/get?file={asset}_1K-JPG.zip"
    req = urllib.request.Request(url, headers={"User-Agent": "accra-flight-pipeline/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = r.read()
    d.mkdir(parents=True, exist_ok=True)
    zipfile.ZipFile(io.BytesIO(data)).extractall(d)
    print(f"  fetched {asset} ({len(data) / 1e6:.1f} MB)", file=sys.stderr)


PH_KIND = {"Color": "diff", "NormalGL": "nor_gl", "Roughness": "rough", "AmbientOcclusion": "ao", "Displacement": "disp"}


def fetch_ph(asset: str, kind: str) -> Path:
    """One map of a Poly Haven texture at 1K (CC0), unless it is cached."""
    import urllib.request
    m = PH_KIND[kind]
    f = PH / asset / f"{asset}_{m}_1k.jpg"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{asset}/{asset}_{m}_1k.jpg"
        req = urllib.request.Request(url, headers={"User-Agent": "accra-flight-pipeline/1.0"})
        with urllib.request.urlopen(req, timeout=120) as r:
            f.write_bytes(r.read())
        print(f"  fetched {asset} {m}", file=sys.stderr)
    return f


def load(asset: str, kind: str, mode: str) -> Image.Image:
    if asset.startswith("ph:"):
        f = [str(fetch_ph(asset[3:], kind))]
    else:
        fetch_asset(asset)
        f = glob.glob(str(SRC / asset / f"*_{kind}.jpg"))
    if not f:
        raise FileNotFoundError(f"{asset} {kind}")
    im = Image.open(f[0]).convert(mode)
    return im.resize((SIZE, SIZE), Image.LANCZOS) if im.size != (SIZE, SIZE) else im


def run() -> None:
    build_set("roads", LAYERS, albedo_flags=[("albedo", ["-uastc", "-uastc_level", "2", "-uastc_rdo_l", "5", "-srgb"]),
                                             ("albedo_etc1s", ["-q", "255", "-srgb"])], height=True)
    build_set("ground", GROUND, albedo_flags=[("albedo", ["-q", "255", "-srgb"])])


def build_set(set_name: str, layers: list, albedo_flags: list, height: bool = False) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    albedo, normal, orm = [], [], []
    for name, asset, xf in layers:
        c = np.asarray(load(asset, "Color", "RGB"))
        if xf == "laterite":
            c = laterite(c)
        n = load(asset, "NormalGL", "RGB")
        if height:
            # (the height in blue, stretched over the byte's range: the shader scales it per layer)
            d = np.asarray(load(asset, "Displacement", "L")).astype(np.float32)
            lo, hi = np.percentile(d, 0.5), np.percentile(d, 99.5)
            d = np.clip((d - lo) / max(1.0, hi - lo) * 255.0, 0, 255).astype(np.uint8)
            na = np.asarray(n).copy()
            na[..., 2] = d
            n = Image.fromarray(na)
        r = np.asarray(load(asset, "Roughness", "L"))
        try:
            ao = np.asarray(load(asset, "AmbientOcclusion", "L"))
        except FileNotFoundError:
            ao = np.full_like(r, 255)
        o = np.stack([ao, r, np.zeros_like(r)], axis=-1)
        half = (SIZE // 2, SIZE // 2)
        for lst, img, tag in ((albedo, Image.fromarray(c), "albedo"), (normal, n.resize(half, Image.LANCZOS), "normal"),
                              (orm, Image.fromarray(o).resize(half, Image.LANCZOS), "orm")):
            p = WORK / f"{set_name}_{name}_{tag}.png"
            img.save(p)
            lst.append(p)
        print(f"  {name}: {asset}", file=sys.stderr)
    sizes = {}
    # roads: albedo 1K UASTC with strong RDO and an ETC1S albedo (the default on Low-High: M4 A/B, docs/PROGRESS.md);
    # normals 512 UASTC; AO/roughness 512 ETC1S (size-first, M4 perf pass)
    UASTC = ["-uastc", "-uastc_level", "2"]
    jobs = [(tag, albedo, flags) for tag, flags in albedo_flags]
    jobs += [("normal", normal, UASTC + ["-uastc_rdo_l", "3", "-linear", "-normal_map"]), ("orm", orm, ["-q", "220", "-linear"])]
    for tag, files, flags in jobs:
        out = OUT / f"{set_name}_{tag}.ktx2"
        cmd = [str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", *flags, "-output_file", str(out), *map(str, files)]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        sizes[tag] = out.stat().st_size
        print(f"  {set_name}_{tag}.ktx2: {sizes[tag] / 1e6:.2f} MB", file=sys.stderr)
    (OUT / f"{set_name}.json").write_text(json.dumps({"layers": [n for n, _, _ in layers], "size": SIZE,
                                                      "source": {n: f"Poly Haven {a[3:]} (CC0)" if a.startswith("ph:") else f"ambientCG {a} (CC0)" for n, a, _ in layers},
                                                      **({"normal_blue": "height"} if height else {}),
                                                      "bytes": sizes}, indent=1))


if __name__ == "__main__":
    run()
