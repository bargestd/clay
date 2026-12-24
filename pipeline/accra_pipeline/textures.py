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

# (layer name, asset, colour transform). 3 Dec 2026, Kobina: "I want PBR textures that look real ... like GTA 6", the
# roads and grounds "one colour", the concrete "like the world is new": scans chosen for their character (Poly Haven,
# CC0): a dark tarred road with its stone chips, a grey cracked one, a bleached one; brushed and cracked concrete; the
# laterite the ground's own.
LAYERS = [
    ("asphalt", "ph:tarred_gravel", None),
    ("asphalt_worn", "ph:asphalt_02", None),
    ("asphalt_light", "ph:asphalt_04", None),
    ("concrete", "ph:brushed_concrete", None),
    # (old concrete was Poly Haven's cracked_concrete_02 until 5 Dec 2026: its crack network covered the whole tile, so
    # every tile showed the same cracks, too many to take out. Kobina: the cracks "only in max 1, 2 places on a road";
    # the road shader draws them there. A weathered concrete with no cracks of its own)
    ("concrete_old", "Concrete044D", None),
    ("pavers", "PavingStones128", None),
    # laterite roads, shoulders and grounds: compacted red earth and its stones (Poly Haven, Rob Tuytel, CC0)
    ("laterite", "ph:red_laterite_soil_stones", None),
    ("gravel", "ph:gravel_road", None),
    ("concrete_clean", "Concrete034", None),
    # rough laterite: dry clods, stones and hollows, for the uneven dirt roads (Poly Haven, Rob Tuytel, CC0), its
    # colour remapped to laterite's as the old brown scan's was
    ("laterite_rough", "ph:brown_mud_dry", "laterite"),
    # a railway's ballast: grey gravel stones (Kobina, 30 Oct 2026: "use https://polyhaven.com/a/gravel_stones for the
    # ballast"; Poly Haven, Amal Kumar, CC0, a 2 m scan)
    ("ballast", "ph:gravel_stones", None),
    # the stone material's faces (src/surface/stone.ts; docs/research/stone-surfaces/README.md D2, D3; 10 Dec 2026):
    # not scans tiled but sixteen real stones a layer, each in its own square, cut out of CC0 scans by stones.py
    # (pitching: Poly Haven rock_wall_13, rock_wall_12, grey_stone_path; riprap: ambientCG PavingStones055, Rocks023)
    ("stones_pitch", "stones:pitch", None),
    ("stones_riprap", "stones:riprap", None),
]


# Scans whose own big marks would repeat with the tile (CLAUDE.md, "No texture is ever seen repeating"): taken out here
# and drawn by the shader where they belong. asphalt_02's cracks (Kobina, 5 Dec 2026, of the road with the scan's cracks
# on every tile: "the cracks should be only in max 1, 2 places on a road and spaced very widely"; the road shader's
# crack sites, roadMaterial.ts CRACK_SITE). dirty_concrete's clumps of soil and litter: with the tile shifted and turned
# in every cell (src/render/antiTile.ts) they would stand over every yard at a cell's spacing, the same clump each time
MARKS = {"ph:asphalt_02": "cracks", "ph:dirty_concrete": "clumps"}


def crack_mask(rgb: np.ndarray, disp: np.ndarray, t: float) -> np.ndarray:
    """A scan's cracks: lines darker and lower than the ground about them at a few pixels' scale (the scan's grit and the
    gaps between its stones are finer, and stay), grown from the surest pixels into the fainter ones along them, and
    kept where they run at least 18 px (2 cm at the road's tile)."""
    from scipy import ndimage as nd
    bl = lambda a, sg: nd.gaussian_filter(a, sg, mode="wrap")
    lum = (rgb.astype(np.float32) / 255.0) ** 2.2 @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    dark = bl(lum, 2.5) / np.maximum(bl(lum, 18), 1e-4)
    low = bl(disp, 2.0) - bl(disp, 16)
    sd = max(float(low.std()), 1e-3)
    strong, weak = (dark < t) & (low < -0.8 * sd), (dark < t + 0.13) & (low < -0.25 * sd)
    k = np.ones((3, 3))
    lab, nl = nd.label(weak, structure=k)
    seeded = np.zeros(nl + 1, bool)
    seeded[np.unique(lab[strong])] = True
    seeded[0] = False
    lab, nl = nd.label(seeded[lab], structure=k)
    keep = np.zeros(nl + 1, bool)
    for i, o in enumerate(nd.find_objects(lab)):
        if o is not None and max(o[0].stop - o[0].start, o[1].stop - o[1].start) >= 18:
            keep[i + 1] = True
    return keep[lab]


def clump_mask(rgb: np.ndarray, disp: np.ndarray, t: float) -> np.ndarray:
    """A scan's clumps (soil, litter, a dark stain a hand or more across, dirty_concrete's): darker than the ground about
    them at a few pixels' scale against 48 px, or a little darker and warmer (soil and dead leaves on grey concrete),
    grown from the surest pixels into the fainter ones about them, kept where at least 10 px across (the grit and the
    pores are finer, and stay)."""
    from scipy import ndimage as nd
    bl = lambda a, sg: nd.gaussian_filter(a, sg, mode="wrap")
    lin = (rgb.astype(np.float32) / 255.0) ** 2.2
    lum = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    dark = bl(lum, 3.0) / np.maximum(bl(lum, 48), 1e-4)
    warm = bl((lin[..., 0] - lin[..., 2]) / np.maximum(lin.sum(-1), 1e-4), 3.0)
    warm -= np.median(warm)
    strong = (dark < t) | ((dark < t + 0.1) & (warm > 0.06))
    weak = (dark < t + 0.16) | ((dark < t + 0.24) & (warm > 0.03))
    k = np.ones((3, 3))
    lab, nl = nd.label(weak, structure=k)
    seeded = np.zeros(nl + 1, bool)
    seeded[np.unique(lab[strong])] = True
    seeded[0] = False
    lab, nl = nd.label(seeded[lab], structure=k)
    keep = np.zeros(nl + 1, bool)
    for i, o in enumerate(nd.find_objects(lab)):
        if o is not None and max(o[0].stop - o[0].start, o[1].stop - o[1].start) >= 10:
            keep[i + 1] = True
    return keep[lab]


# each kind of mark: the mask that finds it and the fill's two passes (the first strict, the second looser)
MARK_KINDS = {"cracks": (crack_mask, (0.74, 0.8)), "clumps": (clump_mask, (0.72, 0.78))}


def uncrack(maps: list[np.ndarray], passes: tuple = (0.74, 0.8), mask_of=crack_mask) -> list[np.ndarray]:
    """Fill a scan's marks (its cracks, or what `mask_of` finds) from clean places of itself. `maps`: colour (RGB) and
    displacement first, then any others (normal, roughness, occlusion), all the same size; every map takes the same
    fill. Each patch of marks (grown 3 px, feathered 5 px more) is copied from the shift, of 80 tried from 5 to 23 % of
    the tile away, whose place has the fewest marks and the nearest tone; tiles wrap. A second pass, looser, takes what
    the first left faint."""
    from scipy import ndimage as nd
    out = [m.astype(np.float32) for m in maps]
    H, W = out[0].shape[:2]
    cands = [(int(round(R * np.cos(a))), int(round(R * np.sin(a)))) for R in (48, 80, 120, 170, 230)
             for a in np.linspace(0, 2 * np.pi, 16, endpoint=False)]
    for t in passes:
        src = [m.copy() for m in out]
        mask = mask_of(src[0], src[1], t)
        if not mask.any():
            continue
        M = nd.binary_dilation(mask, structure=np.ones((3, 3)), iterations=3)
        alpha = np.clip(1.0 - nd.distance_transform_edt(~M) / 5.0, 0.0, 1.0)
        lum = (src[0] / 255.0) ** 2.2 @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        tone = nd.gaussian_filter(lum, 24, mode="wrap")
        lab, nl = nd.label(alpha > 0, structure=np.ones((3, 3)))
        for i, o in enumerate(nd.find_objects(lab)):
            if o is None:
                continue
            ys, xs = np.nonzero(lab[o] == i + 1)
            ys, xs = ys + o[0].start, xs + o[1].start
            ref = max(float(tone[ys, xs].mean()), 1e-4)
            best = min(cands, key=lambda c: M[(ys + c[1]) % H, (xs + c[0]) % W].mean() * 10.0
                       + float(np.abs(tone[(ys + c[1]) % H, (xs + c[0]) % W] - tone[ys, xs]).mean()) / ref)
            sy, sx, a = (ys + best[1]) % H, (xs + best[0]) % W, alpha[ys, xs]
            for m, d in zip(src, out):
                aa = a[:, None] if m.ndim == 3 else a
                d[ys, xs] = m[ys, xs] * (1.0 - aa) + m[sy, sx] * aa
    return [np.clip(m + 0.5, 0, 255).astype(np.uint8) if maps[k].dtype == np.uint8 else m for k, m in enumerate(out)]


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


def flatten(rgb: np.ndarray, sigma: float = 0.2, keep: float = 0.4) -> np.ndarray:
    """Take out a scan's light and shade at the scale of its own tile (a lighter corner, a darker patch a metre or two
    across), keeping its grit and stones and its hue: tiled, that shade reads from the air as a grid of soft squares
    over a yard or a road (Kobina, 3 Dec 2026: grounds that should look real, "like in every AAA game"). Luminance over
    its blur (a Gaussian `sigma` of the tile wide, wrapped, as the tile repeats), in linear light; `keep` of it left."""
    lin = (rgb.astype(np.float32) / 255.0) ** 2.2
    lum = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    s = sigma * lum.shape[0]
    fy, fx = np.fft.fftfreq(lum.shape[0])[:, None], np.fft.fftfreq(lum.shape[1])[None, :]
    low = np.real(np.fft.ifft2(np.fft.fft2(lum) * np.exp(-2.0 * (np.pi * s) ** 2 * (fx * fx + fy * fy))))
    ratio = (lum.mean() / np.maximum(low, 1e-4)) ** (1.0 - keep)
    return (np.clip(lin * ratio[..., None], 0.0, 1.0) ** (1.0 / 2.2) * 255.0 + 0.5).astype(np.uint8)


def flatten1(ch: np.ndarray, sigma: float, keep: float) -> np.ndarray:
    """The same for one channel (a scan's occlusion, its roughness): its shade at the tile's scale taken out. The
    ground's occlusion and roughness are read once a pixel, with no second sample to break the repeat, and a stonier
    band across a tile drew from the air as stripes after its colour had been flattened (3 Dec 2026)."""
    v = ch.astype(np.float32) / 255.0
    s = sigma * v.shape[0]
    fy, fx = np.fft.fftfreq(v.shape[0])[:, None], np.fft.fftfreq(v.shape[1])[None, :]
    low = np.real(np.fft.ifft2(np.fft.fft2(v) * np.exp(-2.0 * (np.pi * s) ** 2 * (fx * fx + fy * fy))))
    return (np.clip(v * (v.mean() / np.maximum(low, 1e-3)) ** (1.0 - keep), 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)


# ground layers = ground.py classes 0..8 (9 = water is procedural), then the layers no class has (the shader lays them:
# wet sand and the strand's shingle on the beach, a second concrete for variety). Poly Haven scans, CC0 (3 Dec 2026).
GROUND = [
    ("laterite", "ph:red_laterite_soil_stones", None),
    ("earth", "ph:rocky_trail_02", None),
    ("grass", "Grass004", None),
    ("leaves", "ph:dry_decay_leaves", None),
    ("sparse", "ph:brown_mud_leaves_01", None),
    ("sand", "ph:dense_sand", None),
    ("mud", "ph:brown_mud_rocks_01", None),
    ("rock", "Rock062", None),
    ("concrete", "ph:dirty_concrete", None),
    ("sand_wet", "ph:damp_beach_sand", None),
    ("shingle", "ph:coast_sand_03", None),
    ("concrete_stained", "ph:concrete_floor_damaged_01", None),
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
    # (the roads' scans flattened as the ground's are, their occlusion and roughness too: hex-tiled, every cell, a little
    # over half a tile, reads another part of the tile, and the shade left at that scale (asphalt_02's occlusion kept
    # the blocks its crack fill left) laid the cells out as a mosaic of lighter and darker hexagons, 5 Dec 2026)
    build_set("roads", LAYERS, albedo_flags=[("albedo", ["-uastc", "-uastc_level", "2", "-uastc_rdo_l", "5", "-srgb"]),
                                             ("albedo_etc1s", ["-q", "255", "-srgb"])], height=True,
              flat=GROUND_FLAT, flat_orm=True)
    build_set("ground", GROUND, albedo_flags=[("albedo", ["-q", "255", "-srgb"])], flat=GROUND_FLAT, flat_orm=True)


# the ground's scans lie over whole fields, seen from the air: a band of stonier earth across a tile (rocky_trail_02)
# read from 50 m up as stripes every 2 m (the look check of 3 Dec 2026). A blur 0.09 of the tile wide takes in the
# shade one and two to a tile; a quarter of it is left
GROUND_FLAT = (0.09, 0.25)

# the plain surfaces' scans (asphalt, concrete) flattened again, finer: their shade a tenth of a tile across taken out,
# their grain kept. asphalt_02's crack fill left angular darker blocks that size, and tiled they drew a dark N in every
# tile of the car park by the Court; hex-tiled, a mosaic of angular patches (5 Dec 2026). The shade a road or a yard
# has at that scale and above is the road shader's (wear, patches, stains, fixed to the world), never the scan's
FINE_FLAT = (0.015, 0.15)
FINE = {"roads": {"asphalt", "asphalt_worn", "asphalt_light", "concrete", "concrete_old", "concrete_clean"},
        "ground": {"concrete"}}


def unslant(n: Image.Image) -> Image.Image:
    """A normal map's mean slope taken out: a scan photographed a little off level leans its every normal one way, and
    turned by the hex tiling's cells (src/render/antiTile.ts) each cell would lean another way and take the sun
    differently (brown_mud_rocks_01 leant 0.09, coast_sand_03 0.04)"""
    v = np.asarray(n).astype(np.float32) / 255.0 * 2.0 - 1.0
    v[..., :2] -= v[..., :2].reshape(-1, 2).mean(0)
    v[..., 2] = np.sqrt(np.clip(1.0 - (v[..., :2] ** 2).sum(-1), 0.0, 1.0))
    return Image.fromarray(np.clip((v + 1.0) * 0.5 * 255.0 + 0.5, 0, 255).astype(np.uint8))


def build_set(set_name: str, layers: list, albedo_flags: list, height: bool = False, flat: tuple = (0.2, 0.4),
              flat_orm: bool = False) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    albedo, normal, orm = [], [], []
    normal_only, stone_normals = [], []
    for name, asset, xf in layers:
        if asset.startswith("stones:"):
            # (made whole by stones.py: its squares neither flattened nor turned, its height already in the blue). In
            # a normal array of their own, the set's normals and these after them (<set>_normal_stones.ktx2, loaded in
            # place of <set>_normal.ktx2 only where Quality.stone is on), its alpha the face's lightness (the root of
            # its linear luminance: the faces are graded nearly grey, the shader tints each stone): so the albedo and
            # ORM arrays keep their eleven layers and their bytes (ETC1S shares one codebook across an array, so a layer
            # added there changes the others), and a preset without the stones downloads nothing more
            from . import stones
            k = asset.split(":", 1)[1]
            paths = {t: WORK / f"stones_{k}_{t}.png" for t in ("albedo", "normal", "orm")}
            if not all(p.exists() for p in paths.values()):
                paths = stones.build(k)
            nrm = Image.open(paths["normal"]).convert("RGB")
            alb = np.asarray(Image.open(paths["albedo"]).convert("RGB").resize(nrm.size, Image.LANCZOS)).astype(np.float32) / 255
            lin = np.where(alb <= 0.04045, alb / 12.92, ((alb + 0.055) / 1.055) ** 2.4)
            lum = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            a8 = np.clip(np.sqrt(lum) * 255 + 0.5, 0, 255).astype(np.uint8)
            p = WORK / f"stones_{k}_nl.png"
            Image.fromarray(np.dstack([np.asarray(nrm), a8])).save(p)
            stone_normals.append(p)
            normal_only.append(name)
            print(f"  {name}: stones.py's {k} faces (normal array only, lightness in alpha)", file=sys.stderr)
            continue
        c = np.asarray(load(asset, "Color", "RGB"))
        n = load(asset, "NormalGL", "RGB")
        r = np.asarray(load(asset, "Roughness", "L"))
        try:
            ao = np.asarray(load(asset, "AmbientOcclusion", "L"))
        except FileNotFoundError:
            ao = np.full_like(r, 255)
        try:
            disp = np.asarray(load(asset, "Displacement", "L")).astype(np.float32)
        except FileNotFoundError:
            disp = None
        if asset in MARKS and disp is not None:
            mask_of, passes = MARK_KINDS[MARKS[asset]]
            c, disp, na, r, ao = uncrack([c, disp, np.asarray(n), r, ao], passes, mask_of)
            n = Image.fromarray(na)
            print(f"  {name}: the scan's {MARKS[asset]} taken out", file=sys.stderr)
        if xf == "laterite":
            c = laterite(c)
        c = flatten(c, *flat)
        if name in FINE.get(set_name, ()):
            c = flatten(c, *FINE_FLAT)
        n = unslant(n)
        if height:
            # (the height in blue, stretched over the byte's range: the shader scales it per layer)
            if disp is None:
                raise FileNotFoundError(f"{asset} Displacement")
            d = disp
            lo, hi = np.percentile(d, 0.5), np.percentile(d, 99.5)
            d = np.clip((d - lo) / max(1.0, hi - lo) * 255.0, 0, 255).astype(np.uint8)
            na = np.asarray(n).copy()
            na[..., 2] = d
            n = Image.fromarray(na)
        # (blue: the scan's height, stretched over the byte's range, where the set's normals do not carry it: the ground's
        # class borders blend by it, stones standing through the sand that drifts round them)
        if height:
            hb = np.zeros_like(r)
        elif disp is not None:
            lo, hi = np.percentile(disp, 0.5), np.percentile(disp, 99.5)
            hb = np.clip((disp - lo) / max(1.0, hi - lo) * 255.0, 0, 255).astype(np.uint8)
        else:
            hb = np.full_like(r, 128)
        if flat_orm:
            ao, r = flatten1(ao, *flat), flatten1(r, *flat)
        o = np.stack([ao, r, hb], axis=-1)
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
    if stone_normals:
        jobs.append(("normal_stones", normal + stone_normals, UASTC + ["-uastc_rdo_l", "3", "-linear", "-normal_map"]))
    for tag, files, flags in jobs:
        out = OUT / f"{set_name}_{tag}.ktx2"
        cmd = [str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", *flags, "-output_file", str(out), *map(str, files)]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        sizes[tag] = out.stat().st_size
        print(f"  {set_name}_{tag}.ktx2: {sizes[tag] / 1e6:.2f} MB", file=sys.stderr)
    (OUT / f"{set_name}.json").write_text(json.dumps({"layers": [n for n, _, _ in layers], "size": SIZE,
                                                      **({"normal_only": normal_only} if normal_only else {}),
                                                      "source": {n: f"Poly Haven {a[3:]} (CC0)" if a.startswith("ph:") else f"stones.py {a[7:]} faces (CC0 scans)" if a.startswith("stones:") else f"ambientCG {a} (CC0)" for n, a, _ in layers},
                                                      **({"normal_blue": "height"} if height else {"orm_blue": "height"}),
                                                      "bytes": sizes}, indent=1))


if __name__ == "__main__":
    run()
