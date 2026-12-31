"""Thatch: the straw of the beach bars' roofs (src/surface/thatch.ts; Kobina, 22 Dec 2026: "the texture for the tatch
roof is shit. get some PBR ones (likely for ploy haven) and add POM for realism").

  public/textures/thatch_albedo.ktx2       1024 px, two layers, UASTC sRGB: the straw's colour, its height in alpha
  public/textures/thatch_normal.ktx2       1024 px, two layers, UASTC linear: the normal's x and y, occlusion, roughness
  public/textures/thatch_albedo_half.ktx2  512 px, ETC1S: the colour and height alone (Low and Medium)
  public/textures/thatch.json              the metres a layer covers, each layer's mean colour, sources, sizes

The layers, from two of Poly Haven's scans of real roofs (CC0, 4096 px over 2.5 m, downloaded on first use):
  0 reed   reed_roof_04 (Rob Tuytel): sun-dried golden reed, from the long combed straws under its ridge
  1 old    riet_01 (Rob Tuytel): old grey reed, gathered into locks by years of rain
  2 ledge  not straw: stacked ledgestone (ledge.py), here because the material that draws both has no sampler to spare

Each layer is a 1 m square laid afresh from the clean straw of its scan (never its heather, moss, tying twigs or the
joins its photographs were put together at): tall pieces, each the best of a few hundred to carry on from the straw
beside it, lapped so that the higher straw shows. Big light and dark patches are levelled: the shader lays the straw in
bundles that each read the square at a place of their own, so nothing it shows can repeat, and it draws the roof's own
patches of weather.

    cd pipeline && uv run --with pillow --with scipy --with opencv-python-headless python -m accra_pipeline.thatch  (SHEET=<file.jpg>: a proof sheet)
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

from .fetch import CACHE
from .ledge import layer as ledge
from .textures import BASISU, OUT, WORK

PH4 = CACHE / "textures" / "polyhaven4k"
SIZE = 1024
METRES = 1.0                                     # a layer's side
SCAN_PX, SCAN_M = 4096, 2.5
N = round(METRES / SCAN_M * SCAN_PX)             # a layer's side in scan px

# (layer, scan, the clean straw it is laid from: x0, y0, x1, y1 in scan px; how much longer its straws are made)
LAYERS = [
    ("reed", "reed_roof_04", [(1960, 300, 3300, 660), (420, 300, 1000, 620), (3420, 300, 4080, 640)], 1.55),
    ("old", "riet_01", [(1050, 20, 4060, 1240)], 1.3),
]
KINDS = {"diff": "jpg", "nor_gl": "jpg", "ao": "jpg", "rough": "jpg", "disp": "png"}
COLS, ROWS, LAP_X, LAP_Y = 13, 5, 52, 130        # the pieces a layer is laid from, and how far they lap (px)


def scan(name: str, kind: str) -> np.ndarray:
    """one map of a Poly Haven scan at 4K (CC0), 0..1, downloaded unless it is cached"""
    ext = KINDS[kind]
    f = PH4 / name / f"{name}_{kind}_4k.{ext}"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://dl.polyhaven.org/file/ph-assets/Textures/{ext}/4k/{name}/{f.name}"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "accra-flight-pipeline/1.0"}), timeout=180) as r:
            f.write_bytes(r.read())
        print(f"  fetched {f.name}", file=sys.stderr)
    if kind == "disp":
        # (sixteen bits: Pillow gives the scan's grey and alpha back in eight, and the straws' height is a small part of it)
        import cv2
        a = cv2.imread(str(f), cv2.IMREAD_UNCHANGED)
        return (a if a.ndim == 2 else a[..., 0]).astype(np.float32) / (65535 if a.dtype == np.uint16 else 255)
    return np.asarray(Image.open(f).convert("RGB" if kind in ("diff", "nor_gl") else "L")).astype(np.float32) / 255


def resize(a: np.ndarray, w: int, h: int) -> np.ndarray:
    ch = [np.asarray(Image.fromarray(c.astype(np.float32), "F").resize((w, h), Image.LANCZOS)) for c in (a[..., None] if a.ndim == 2 else a).transpose(2, 0, 1)]
    o = np.stack(ch, axis=-1)
    return o[..., 0] if a.ndim == 2 else o


def blur(a: np.ndarray, s: float, mode: str = "wrap") -> np.ndarray:
    from scipy import ndimage as nd
    return nd.gaussian_filter(a, (s, s) if a.ndim == 2 else (s, s, 0), mode=mode)


def prefer(a: float | np.ndarray, ha: np.ndarray, hb: np.ndarray) -> np.ndarray:
    """how much of the first of two straws lying over each other shows, at the blend's place `a` (1: the first alone):
    the higher one wins, so the join runs round whole straws and never through a ghost of two"""
    d = 0.12
    x, y = a * 1.8 + ha, (1 - a) * 1.8 + hb
    m = np.maximum(x, y) - d
    wa, wb = np.maximum(x - m, 0), np.maximum(y - m, 0)
    return wa / np.maximum(wa + wb, 1e-6)


def spread(a: np.ndarray, lo: float, hi: float) -> np.ndarray:
    p, q = np.percentile(a, lo), np.percentile(a, hi)
    return np.clip((a - p) / max(q - p, 1e-6), 0, 1)


def lay(src: list[np.ndarray], seed: int) -> np.ndarray:
    """a square of straw, N px a side, that tiles: laid from tall pieces of the clean straw in `src` (its channels: height
    first), column by column, each column at a height of its own. A piece is the one of a few hundred tries that carries
    on best from what lies beside it, moved sideways until its straws meet theirs; where two lap, the higher straw shows"""
    rng = np.random.default_rng(seed)
    ch = src[0].shape[2]
    out = np.zeros((N, N, ch), np.float32)
    full = np.zeros((N, N), bool)
    bw, bh = N // COLS + LAP_X + 1, N // ROWS + LAP_Y + 1
    small = [s[::4, ::4, :2] for s in src]
    room = np.array([max(s.shape[0] - bh - 1, 1) * max(s.shape[1] - bw - 12, 1) for s in src], np.float64)
    ramp = lambda n, lap: np.clip((np.arange(n) + 0.5) / lap, 0, 1).astype(np.float32)
    left, right = ramp(bw, LAP_X)[None, :], ramp(bw, LAP_X)[::-1][None, :]
    top, foot = ramp(bh, LAP_Y)[:, None], ramp(bh, LAP_Y)[::-1][:, None]
    for c in range(COLS):
        x = round(c * N / COLS)
        phase = int(rng.integers(0, N))
        for r in range(ROWS):
            y = (round(r * N / ROWS) + phase) % N
            iy, ix = (y + np.arange(bh)) % N, (x + np.arange(bw)) % N
            was, there = out[np.ix_(iy, ix)], full[np.ix_(iy, ix)]
            best: list[tuple[float, int, int, int]] = []
            th, wd = there[::4, ::4], was[::4, ::4, :2]
            k = int(th.sum())
            for _ in range(700 if k else 1):
                i = int(rng.choice(len(src), p=room / room.sum()))
                sy, sx = int(rng.integers(0, max(src[i].shape[0] - bh, 1))), int(rng.integers(6, src[i].shape[1] - bw - 6))
                p = small[i][sy // 4:sy // 4 + th.shape[0], sx // 4:sx // 4 + th.shape[1]]
                if p.shape[:2] != th.shape:
                    continue
                e = float((((p - wd) ** 2).sum(-1) * th).sum()) / max(k, 1)
                best.append((e, i, sy, sx))
            best.sort(key=lambda t: t[0])
            pick, err = best[0], 1e9
            if k:
                for _, i, sy, sx in best[:10]:
                    for dx in range(-5, 6):
                        p = src[i][sy:sy + bh, sx + dx:sx + dx + bw, :2]
                        e = float((((p - was[..., :2]) ** 2).sum(-1) * there).sum())
                        if e < err:
                            pick, err = (0.0, i, sy, sx + dx), e
            _, i, sy, sx = pick
            piece = src[i][sy:sy + bh, sx:sx + bw]
            # (the new piece fades in from whichever of its edges meet straw already laid)
            w = np.ones((bh, bw), np.float32)
            for edge, on in ((left, there[:, 0].mean()), (right, there[:, -1].mean()), (top, there[0].mean()), (foot, there[-1].mean())):
                if on > 0.3:
                    w = np.minimum(w, np.broadcast_to(edge, w.shape))
            m = np.where(there, prefer(w, piece[..., 0], was[..., 0]), 1.0)[..., None]
            out[np.ix_(iy, ix)] = was * (1 - m) + piece * m
            full[np.ix_(iy, ix)] = True
    assert full.all()
    return out


def layer(name: str, asset: str, rects: list, longer: float) -> tuple[np.ndarray, np.ndarray]:
    """(colour and height, normal and occlusion and roughness) of a layer, 0..1, 1024 px"""
    from scipy import ndimage as nd
    full = {k: scan(asset, k) for k in KINDS}
    W3 = np.array([0.2126, 0.7152, 0.0722], np.float32)
    src, rgbs = [], []
    pad = 150
    for x0, y0, x1, y1 in rects:
        ys, xs = slice(max(y0 - pad, 0), min(y1 + pad, SCAN_PX)), slice(max(x0 - pad, 0), min(x1 + pad, SCAN_PX))
        rgb = np.maximum(full["diff"][ys, xs] ** 2.2, 1e-4)
        lum = rgb @ W3
        g = lambda a, s: nd.gaussian_filter(a, s, mode="nearest")
        # the patches of light and dark levelled, and how strong the straw's own contrast is evened out
        log = np.log(lum)
        flat = log - g(log, 45)
        flat /= np.clip(np.sqrt(g(flat * flat, 60)) / max(float(flat.std()), 1e-4), 0.75, 1.5)
        # the straws' height: what the scan's own height has at the size of a lock and under, and the light on them (a
        # straw lying on top is lit, the gaps between are dark), which is sharper than the scan's height
        disp = full["disp"][ys, xs]
        fine = disp - g(disp, 40)
        fine /= np.clip(np.sqrt(g(fine * fine, 70)), 1e-5, None)
        kd, kl = (0.8, 0.8) if name == "reed" else (0.45, 1.0)
        h = spread(kd * fine + kl * g(flat, 1.0) / float(flat.std()), 1.0, 99.0)
        nor = full["nor_gl"][ys, xs] * 2 - 1
        sl = nor[..., :2] / np.maximum(nor[..., 2:], 0.15)
        sl -= np.stack([g(sl[..., 0], 30), g(sl[..., 1], 30)], axis=-1)
        tint = np.stack([g(rgb[..., c], 1.6) for c in range(3)], axis=-1) / np.maximum(g(lum, 1.6), 1e-4)[..., None]
        ao = full["ao"][ys, xs] / max(float(np.percentile(full["ao"][ys, xs], 90)), 1e-3)
        m = np.concatenate([h[..., None], np.exp(flat)[..., None], tint, sl, ao[..., None], full["rough"][ys, xs][..., None]], axis=-1).astype(np.float32)
        m = m[y0 - ys.start:y1 - ys.start, x0 - xs.start:x1 - xs.start]
        rgbs.append(rgb[y0 - ys.start:y1 - ys.start, x0 - xs.start:x1 - xs.start].reshape(-1, 3))
        # (its straws made longer: grass is laid in lengths of a metre, these are a hand and a half)
        m = resize(m, m.shape[1], round(m.shape[0] * longer)).astype(np.float32)
        m[..., 6] /= longer
        src.append(m)
    mean = np.concatenate(rgbs).mean(0)
    sq = lay(src, 7 if name == "reed" else 11)
    c = resize(sq, SIZE, SIZE)
    h, light, tint, sl, ao, r = c[..., 0], c[..., 1], c[..., 2:5], c[..., 5:7], c[..., 7], c[..., 8]
    # its odd colours (heather, moss, lichen) brought to the straw's, then one mean colour
    mt = mean / (mean @ W3)
    odd = np.clip(1 + (tint / mt - 1) * 0.5, 0.88, 1.13)
    # (the old straw's silver highlights a little softened: the scan has the sun's in them)
    rgb = np.clip(light, 0.08, 9.0)[..., None] ** (1.0 if name == "reed" else 0.86) * mt * odd
    rgb /= np.maximum(blur(rgb @ W3, 70), 1e-3)[..., None] ** 0.9
    rgb *= mean / rgb.mean((0, 1))
    # (its slopes no steeper than the relief the shader gives it: a straw's side is seen by the parallax)
    slp = np.clip(sl, -1.4, 1.4)
    n3 = np.concatenate([slp, np.ones(slp.shape[:2] + (1,), np.float32)], axis=-1)
    n3 /= np.linalg.norm(n3, axis=-1, keepdims=True)
    hh = spread(h - 0.6 * (blur(h, 40) - h.mean()), 0.5, 99.5)
    ao = np.clip(0.35 + 0.65 * np.clip(ao, 0, 1), 0, 1) * (0.72 + 0.28 * np.clip(hh * 1.6, 0, 1))
    r = np.clip(0.86 + (r - r.mean()) * 0.6, 0.55, 1.0)
    a = np.concatenate([np.clip(rgb, 0, 1) ** (1 / 2.2), hh[..., None]], axis=-1)
    n = np.stack([n3[..., 0] * 0.5 + 0.5, n3[..., 1] * 0.5 + 0.5, ao, r], axis=-1)
    return a.astype(np.float32), n.astype(np.float32)


def run() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    files: dict[str, list[Path]] = {"albedo": [], "normal": [], "albedo_half": []}
    means, proofs = [], []
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(len(LAYERS)) as ex:
        stone = ex.submit(ledge)
        made = [*ex.map(layer, *zip(*LAYERS)), stone.result()]
    for (name, asset, *_), (a, n) in zip([*LAYERS, ("ledge", "grey_stone_path, rock_wall_12, rock_wall_13")], made):
        lin = (a[..., :3] ** 2.2).mean((0, 1))
        means.append([round(float(v), 4) for v in lin])
        proofs.append((a, n))
        q = lambda v: Image.fromarray(np.clip(v * 255 + 0.5, 0, 255).astype(np.uint8), "RGBA")
        for tag, im in (("albedo", q(a)), ("normal", q(n)), ("albedo_half", q(resize(a, SIZE // 2, SIZE // 2)))):
            p = WORK / f"thatch_{name}_{tag}.png"
            im.save(p)
            files[tag].append(p)
        print(f"  {name}: {asset}, mean {means[-1]}", file=sys.stderr)
    if os.environ.get("SHEET"):
        proof(proofs, Path(os.environ["SHEET"]))
    if os.environ.get("PROOF_ONLY"):
        return
    UASTC = ["-uastc", "-uastc_level", "2"]
    sizes, jobs = {}, []
    for tag, flags in (("albedo", UASTC + ["-uastc_rdo_l", "1.5", "-srgb"]), ("normal", UASTC + ["-uastc_rdo_l", "1.5", "-linear"]),
                       ("albedo_half", ["-q", "220", "-srgb"])):
        out = OUT / f"thatch_{tag}.ktx2"
        jobs.append((tag, out, subprocess.Popen([str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", *flags, "-output_file", str(out),
                                                 *map(str, files[tag])], stdout=subprocess.DEVNULL)))
    for tag, out, job in jobs:
        if job.wait():
            raise SystemExit(f"basisu failed on {out.name}")
        sizes[tag] = out.stat().st_size
        print(f"  {out.name}: {sizes[tag] / 1e6:.2f} MB", file=sys.stderr)
    (OUT / "thatch.json").write_text(json.dumps({
        "layers": [*(l[0] for l in LAYERS), "ledge"], "size": SIZE, "metres": METRES, "mean_linear": means,
        "alpha": "height", "normal": "x, y, occlusion, roughness",
        "source": {n: f"Poly Haven {a} (Rob Tuytel, CC0)" for n, a, *_ in LAYERS} | {"ledge": "Poly Haven grey_stone_path, rock_wall_12, rock_wall_13 (CC0), laid by ledge.py"}, "bytes": sizes}, indent=1))


def proof(ls: list, f: Path) -> None:
    """each layer's colour tiled 2 x 2 at half size, and its height, normal and occlusion"""
    s = SIZE
    im = Image.new("RGB", (s * 2, s * len(ls)))
    for i, (a, n) in enumerate(ls):
        t = Image.fromarray((np.clip(a[..., :3], 0, 1) * 255).astype(np.uint8)).resize((s // 2, s // 2), Image.LANCZOS)
        for x in range(2):
            for y in range(2):
                im.paste(t, (x * s // 2, i * s + y * s // 2))
        for k, v in enumerate((a[..., 3], n[..., 2], n[..., 0], n[..., 1])):
            g = Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).resize((s // 2, s // 2), Image.LANCZOS)
            im.paste(g.convert("RGB"), (s + (k % 2) * s // 2, i * s + (k // 2) * s // 2))
    im.save(f, quality=90)


if __name__ == "__main__":
    run()
