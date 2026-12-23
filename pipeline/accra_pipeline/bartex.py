"""The beach bars' own materials (src/surface/bar.ts; Kobina, 22 Dec 2026: "I don't like the quality of the beach bars ...
they all look alike and lack character ... I'm not impressed with where they serve or the bar counters", and of the scans:
"If the final thing going into game isn't too big ok").

  public/textures/bar_a0..a2.ktx2   the colours, ETC1S sRGB, 1024 px a layer, in three files (each its own codebook)
  public/textures/bar_n.ktx2        the scans' slopes, ETC1S linear, 512 px a layer: x in the colour, y in the alpha
  public/textures/bar_half.ktx2     the scans' colours at 512 px (Low and Medium)
  public/textures/bar_half_art.ktx2 the pictures at 512 px (Low; Medium reads bar_a2)
  public/textures/bar.json          the layers, their strips and sizes in metres: what blender/lib/barkit.py lays its
                                    boards, canes, slabs and signs with

A layer of planks is not the scan as it was photographed but its best planks side by side, each a strip the kit cuts one
board from: the scan's own pixels across the grain (0.5 to 1 mm), half as many along it, and the strip runs on along v.
Each board of a bar reads a strip at a place of its own, so no plank of a bar shows the same knots as the next.

A layer's alpha is how far the model's colour goes: all of it (stained wood, tinted terrazzo), or its paint alone (peeling
and worn paint: wood, primer and rust stay the scan's, the coat takes any colour; there the picture holds the coat's light
and dark only), or, on the weaves and the painted pictures, what is there and what is a hole.

The scans are Poly Haven's and ambientCG's (CC0; accra_pipeline/barscans.py fetches them), the pictures are
accra_pipeline/barart.py's.

    cd pipeline && uv run --with pillow --with scipy python -m accra_pipeline.bartex   (SHEET=<file.jpg>, PROOF_ONLY=1)
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from .fetch import CACHE
from .textures import BASISU, OUT, WORK

PH, ACG, PH1 = CACHE / "textures" / "polyhaven2k", CACHE / "textures" / "ambientcg", CACHE / "textures" / "polyhaven"
ART = CACHE / "barkit"
SIZE = 1024
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)

to_lin = lambda s: np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4).astype(np.float32)
to_srgb = lambda l: np.where(l <= 0.0031308, l * 12.92, 1.055 * np.maximum(l, 0) ** (1 / 2.4) - 0.055).astype(np.float32)


def img(p: Path, mode: str = "RGB") -> np.ndarray:
    return np.asarray(Image.open(p).convert(mode)).astype(np.float32) / 255


def scan(name: str) -> np.ndarray:
    """a scan as one array: linear colour with its hollows' shade in it (0-2), slopes x right and y up (3, 4), coverage (5)"""
    if (PH / name).exists():
        d = PH / name
        rgb, nor, ao = to_lin(img(d / f"{name}_diff_2k.jpg")), img(d / f"{name}_nor_gl_2k.jpg") * 2 - 1, img(d / f"{name}_arm_2k.jpg")[..., 0]
        op = np.ones(ao.shape, np.float32)
    else:
        d = ACG / name
        one = lambda k, mode="RGB": img(next(d.glob(f"*_{k}.jpg")), mode) if list(d.glob(f"*_{k}.jpg")) else None
        rgb, nor = to_lin(one("Color")), one("NormalGL") * 2 - 1
        ao, op = one("AmbientOcclusion", "L"), one("Opacity", "L")
        ao = np.ones(rgb.shape[:2], np.float32) if ao is None else ao
        op = np.ones(rgb.shape[:2], np.float32) if op is None else op
    sl = nor[..., :2] / np.maximum(nor[..., 2:], 0.2)
    return np.concatenate([rgb * (ao ** 0.7)[..., None], sl, op[..., None]], axis=-1).astype(np.float32)


def turn(a: np.ndarray) -> np.ndarray:
    """a quarter turn: what ran across runs up"""
    b = np.rot90(a, 1).copy()
    b[..., 3], b[..., 4] = -np.rot90(a[..., 4], 1), np.rot90(a[..., 3], 1)
    return b


def cut(a: np.ndarray, x0: int, x1: int, w: int, h: int = SIZE, y0: int = 0, y1: int | None = None) -> np.ndarray:
    """columns x0..x1 (and rows) of a scan at w x h px"""
    y1 = a.shape[0] if y1 is None else y1
    p = a[np.ix_(np.arange(y0, y1) % a.shape[0], np.arange(x0, x1) % a.shape[1])]
    if y0 == 0 and y1 == a.shape[0]:                 # (resized with the wrap beyond its ends, so it still runs on)
        m = max(8, 8 * p.shape[0] // h)
        e = np.concatenate([p[-m:], p, p[:m]])
        k = round(m * h / p.shape[0])
        return resize(e, w, h + 2 * k)[k:k + h]
    return resize(p, w, h)


def resize(a: np.ndarray, w: int, h: int) -> np.ndarray:
    return np.stack([np.asarray(Image.fromarray(a[..., c], "F").resize((w, h), Image.LANCZOS)) for c in range(a.shape[2])], axis=-1).astype(np.float32)


def blur(a: np.ndarray, s: float) -> np.ndarray:
    from scipy import ndimage as nd
    return nd.gaussian_filter(a, s, mode="wrap")


ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def even(a: np.ndarray, s: float = 160, k: float = 0.7) -> np.ndarray:
    """a photograph's broad light and dark levelled"""
    l = np.maximum(a[..., :3] @ LUM, 1e-3)
    g = blur(l, s)
    a[..., :3] *= ((g.mean() / g) ** k)[..., None]
    return a


def painted(a: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """where there is paint, its light and dark alone, 0.5 (linear) its mean"""
    l = a[..., :3] @ LUM
    m = float((l * mask).sum() / max(mask.sum(), 1))
    g = np.clip(0.5 * (np.maximum(l, 1e-4) / m) ** 0.85, 0.02, 1.0)
    a[..., :3] = a[..., :3] * (1 - mask[..., None]) + g[..., None] * mask[..., None]
    a[..., 5] = mask
    return a


# ---------------------------------------------------------------------------------------------------- the layers
def planks(name: str, strips: list[tuple[int, int]], scan_m: float, turned: bool = False, mask=None):
    """(the layer, its strips in px, the metres of one px across, the metres its height covers)"""
    a = scan(name)
    if turned:
        a = turn(a)
    n = a.shape[1]
    if mask:
        a = painted(a, mask(a))
    widths = [x1 - x0 for x0, x1 in strips]
    k = SIZE / sum(widths)
    out, at, x = [], [], 0
    for i, (x0, x1) in enumerate(strips):
        w = round((x1 - x0) * k) if i < len(strips) - 1 else SIZE - x
        out.append(cut(a, x0, x1, w))
        at.append((x, x + w))
        x += w
    return np.concatenate(out, axis=1), at, scan_m / n / k, scan_m


def boat():
    return planks("worn_planks", [(6, 236), (246, 450), (468, 690), (694, 888), (896, 1060), (1068, 1230), (1402, 1535), (1540, 1705), (1712, 1864), (1872, 2028)], 1.4)


def pale():
    # (turned: row y from the top is column 2047 - y... a quarter turn left puts the picture's right edge on top and its top
    # edge on the left, so a row's columns are its own rows)
    rows = [(52, 155), (163, 254), (262, 366), (374, 483), (491, 602), (610, 711), (719, 814), (822, 924), (1034, 1128), (1136, 1236)]
    return planks("raw_plank_wall", rows, 1.87, True)


def grey():
    return planks("old_planks_02", [(50, 306), (340, 636), (648, 905), (1228, 1486)], 2.0)


def peel():
    def green(a):
        # all that is left of any of its coats, not the last one alone: whatever is not the brown of the wood (a red, black
        # or green coat over an older one takes the bar's colour whole)
        l = np.maximum(a[..., :3] @ LUM, 1e-3)
        r, g, b = (blur(a[..., i] / l, 0.8) for i in range(3))
        return np.maximum(ramp(g - r, 0.10, 0.45), 1 - ramp(r - b, 0.18, 0.55))
    a, at, mpx, high = planks("weathered_peeling_timber", [(170, 350), (357, 538), (737, 918), (926, 1103), (1301, 1482), (1490, 1664)], 1.1, mask=green)
    # (on a wall of it the bare wood, near black beside white paint and half of every board, read as birch bark: the small
    # bare spots painted over, what stays bare as light as wood the sea air has greyed)
    m, rgb = a[..., 5].copy(), np.clip(a[..., :3], 1e-4, None)
    l = rgb @ LUM
    # (grain, cracks and brush alone, the coat's and the bare wood's each against its own kind)
    own = lambda w: l / np.maximum(blur(l * w, 9) / np.maximum(blur(w, 9), 1e-3), 1e-3)
    fine = own(m) * m + own(1 - m) * (1 - m)
    wide = blur(1 - m, 20) + 0.22 * (blur(1 - m, 5) - 0.5) + 0.10 * (1 - np.clip(fine, 0.5, 1.5))
    p = [float(np.percentile(wide, q)) for q in (90, 93)]     # (where most of the wood is bare already: there alone)
    keep = (ramp(blur(1 - m, 2.2), 0.50, 0.66) * ramp(wide, *p))[..., None]
    wood = np.clip(0.27 * fine ** 1.25, 0.05, 0.6)[..., None] * np.array([1.16, 0.98, 0.78], np.float32)
    old = 1 - 0.08 * ramp(1 - m, 0.35, 0.9)                   # (what was bare and is painted over: thinner, a shade darker)
    coat = np.clip(0.5 * np.clip(fine, 0.4, 1.5) ** 0.7 * old, 0.12, 0.85)[..., None]
    a[..., :3] = coat * (1 - keep) + wood * keep
    a[..., 5] = (1 - keep)[..., 0]
    return a, at, mpx, high


def flake():
    def blue(a):
        l = np.maximum(a[..., :3] @ LUM, 1e-3)
        return ramp(blur((a[..., 2] - a[..., 0]) / l, 0.8), -0.15, 0.55)
    return planks("PaintedWood008B", [(0, 1024)], 1.0, True, blue)


def rust():
    def red(a):
        l = np.maximum(a[..., :3] @ LUM, 1e-3)
        return ramp(blur((a[..., 0] - a[..., 2]) / l, 1.2), 0.9, 1.5) * ramp(blur(l, 1.2), 0.035, 0.09)
    a = scan("rusty_painted_metal")
    a = painted(a, red(a))
    # (its own corrugations are the model's to make: the slopes kept fine only)
    for c in (3, 4):
        a[..., c] -= blur(a[..., c], 14)
    return cut(a, 0, 2048, SIZE), [(0, SIZE)], 2.2 / SIZE, 2.2


def teak():
    """two woods with no boards in them: teak veneer (1 m a height), and a dark worn table's top (its 55 cm twice, the
    second time half a width along)"""
    t = even(turn(scan("teak_veneer")))
    d = even(turn(scan("wood_table_worn")), 200, 0.5)
    n = d.shape[0]
    a = cut(t, 0, 1024, 512)                         # half its width, 0.5 m
    x = resize(np.concatenate([d, d[:64]]), 512, 512 + 16)
    y = np.roll(x, 233, axis=1)
    w = ramp(np.arange(16, dtype=np.float32), -1, 16)[:, None, None]
    both = np.concatenate([x[:512], y[:512]])
    both[512:528] = x[512:528] * (1 - w) + y[:16] * w
    both[0:16] = y[512:528] * (1 - w) + x[:16] * w
    return np.concatenate([a, both], axis=1), [(0, 512), (512, 1024)], 0.5 / 512, 1.0


def bamboo():
    a = even(scan("Bamboo001C"))
    # (the round of each cane is the model's: the scan's own slope across is taken out, its fibres and nodes kept)
    a[..., 3] -= blur(a[..., 3], 5)
    # (its canes are 42.7 px: the first starts at 36)
    a = np.roll(a, -36, axis=1)
    return a, [(round(i * SIZE / 24), round((i + 1) * SIZE / 24)) for i in range(24)], 0.0010, 1.02


def mat():
    return cut(even(scan("bamboo_wall_02")), 0, 2048, SIZE), [(0, SIZE)], 1.7 / SIZE, 1.7


def weave():
    return cut(even(scan("bamboo_wall_03")), 0, 2048, SIZE), [(0, SIZE)], 1.85 / SIZE, 1.85


def odds():
    """things with holes in them, each a strip that runs on along v: fine cane weave (its strands along v: round a lamp),
    rope (along v), dark rattan, a fishing net"""
    a = turn(scan("Wicker010A"))
    w = np.concatenate([cut(a, 0, 1024, 256, 256)] * 4)
    r = turn(scan("Rope001"))
    r = cut(r, 0, 512, 64)
    r[..., 5] = 1
    b = turn(scan("Wicker007B"))
    k = np.concatenate([resize(b, 192, 256)] * 4)
    n = cut(scan("Net002A"), 0, 1024, 512, 512)
    n = np.concatenate([n, n])
    # (what is under a hole takes the colour beside it, so that small pictures of it do not go dark at the edges)
    for p in (w, k, n):
        m = p[..., 5:6]
        near = np.stack([blur(p[..., c] * m[..., 0], 3) for c in range(3)], -1) / np.maximum(blur(m[..., 0], 3), 1e-2)[..., None]
        p[..., :3] = p[..., :3] * m + np.minimum(near, 1) * (1 - m)
    return np.concatenate([w, r, k, n], axis=1), [(0, 256), (256, 320), (320, 512), (512, 1024)], 0.18 / 256, 0.72


def stone():
    """four squares of 512 px, a slab each: terrazzo (its cement takes the model's colour), black and white marble, and a
    floated cement floor"""
    t = scan("Terrazzo009")
    l = t[..., :3] @ LUM
    sat = (t[..., :3].max(-1) - t[..., :3].min(-1)) / np.maximum(t[..., :3].max(-1), 1e-3)
    m = ramp(blur(l, 0.7), 0.55, 0.68) * (1 - ramp(sat, 0.10, 0.2))
    t = painted(t, m)
    t[..., :3] = np.clip(t[..., :3], 0, 1)
    b, w = scan("Marble016"), scan("Marble012")
    c = PH1 / "brushed_concrete"
    f = np.zeros((SIZE, SIZE, 6), np.float32)
    src = Image.open(sorted(c.glob("*diff*"))[0]).convert("RGB")
    f[..., :3] = to_lin(np.asarray(src.resize((SIZE, SIZE), Image.LANCZOS)).astype(np.float32) / 255)
    f = even(f, 200, 0.8)
    # (a floated floor under feet and spilt drinks: its light and dark drawn out, broad worn and damp patches laid over)
    l = np.maximum(f[..., :3] @ LUM, 1e-3)
    n = np.random.default_rng(7).standard_normal((SIZE, SIZE)).astype(np.float32)
    band = lambda s_: (lambda g: g / g.std())(blur(n, s_))
    k = (l / l.mean()) ** 1.5 * np.exp(0.10 * band(46) + 0.075 * band(15) + 0.03 * band(4)) * (1 - 0.30 * ramp(band(62), 0.9, 1.7) * ramp(band(6), -1.6, 0.4))
    f[..., :3] *= (k / (l / l.mean()))[..., None]
    f[..., :3] *= 0.40 / float((f[..., :3] @ LUM).mean())    # (at a middle brightness: a floor is as light as its tint)
    q = [cut(p, 0, 1024, 512, 512) for p in (t, b, w, f)]
    for p in q[1:]:
        p[..., 5] = 1
    q[0][..., 5] = np.clip(q[0][..., 5], 0, 1)
    a = np.concatenate([np.concatenate(q[:2], 1), np.concatenate(q[2:], 1)])
    return a, [(0, 512), (512, 1024)], 0.6 / 512, 1.2


# (name, how it is made, how its alpha is meant: all, paint, hole)
SCANS = [("boat", boat, "all"), ("pale", pale, "all"), ("grey", grey, "all"), ("teak", teak, "all"), ("peel", peel, "paint"), ("flake", flake, "paint"),
         ("bamboo", bamboo, "all"), ("mat", mat, "all"), ("weave", weave, "all"), ("odds", odds, "hole"), ("rust", rust, "paint"), ("stone", stone, "all")]
ARTS = 9
SPLIT = [6, 12, 21]                                  # (the colour files: layers up to each)


def one(i: int):
    name, make, kind = SCANS[i]
    a, strips, mpx, high = make()
    rgb = np.clip(a[..., :3], 0, 4)
    lum = float((rgb @ LUM).mean())
    # a natural layer is stored at a middle brightness, so eight bits hold a dark wood; `natural` brings it back
    k = 1.0
    if kind != "paint" and name != "stone":
        k = 0.24 / lum
        rgb = rgb * k
    # (nothing blown out: the brightest hundredth folded in)
    top = float(np.percentile(rgb.max(-1), 99.5))
    if top > 1:
        rgb = rgb / (1 + np.maximum(rgb - 0.7, 0) / 0.6)
    alpha = np.ones(rgb.shape[:2], np.float32) if kind == "all" and name != "stone" else np.clip(a[..., 5], 0, 1)
    sl = resize(a[..., 3:5], SIZE // 2, SIZE // 2)
    sl = np.clip(sl, -1.6, 1.6)
    n3 = np.concatenate([sl, np.ones(sl.shape[:2] + (1,), np.float32)], -1)
    n3 /= np.linalg.norm(n3, axis=-1, keepdims=True)
    q = lambda v: np.clip(v * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(q(np.concatenate([to_srgb(np.clip(rgb, 0, 1)), alpha[..., None]], -1)), "RGBA").save(WORK / f"bar_{i:02d}.png")
    x, y = q(n3[..., 0] * 0.5 + 0.5), q(n3[..., 1] * 0.5 + 0.5)
    Image.fromarray(np.stack([x, x, x, y], -1), "RGBA").save(WORK / f"bar_n{i:02d}.png")
    return {"name": name, "alpha": kind, "natural": round(1 / k, 4), "m": [round(mpx * SIZE, 4), round(high, 4)],
            "strips": [[round(s0 / SIZE, 5), round(s1 / SIZE, 5)] for s0, s1 in strips], "lum": round(float((np.clip(rgb, 0, 1) @ LUM).mean()), 4)}


def run() -> None:
    from concurrent.futures import ProcessPoolExecutor
    WORK.mkdir(parents=True, exist_ok=True)
    only = [int(x) for x in os.environ["ONLY"].split(",")] if os.environ.get("ONLY") else range(len(SCANS))
    with ProcessPoolExecutor(4) as ex:
        made = dict(zip(only, ex.map(one, only)))
    jf = OUT / "bar.json"
    old = json.loads(jf.read_text()) if jf.exists() else {}
    layers = [made.get(i) or old["layers"][i] for i in range(len(SCANS))]
    art = json.loads((ART / "art.json").read_text()) if (ART / "art.json").exists() else {}
    for k in range(ARTS):
        p = ART / f"art{k}.png"
        im = Image.open(p).convert("RGBA") if p.exists() else Image.new("RGBA", (SIZE, SIZE), (128, 128, 128, 255))
        im.resize((SIZE, SIZE)).save(WORK / f"bar_{len(SCANS) + k:02d}.png")
        layers.append({"name": f"art{k}", "alpha": "hole"})
    n = len(SCANS) + ARTS
    pics = {k: {"l": len(SCANS) + v["sheet"], "r": [round(v["px"][0] / SIZE, 5), round(v["px"][1] / SIZE, 5), round(v["px"][2] / SIZE, 5), round(v["px"][3] / SIZE, 5)],
                "w": v["w"], "h": v["h"], "tiles": v.get("tiles", False)} for k, v in art.items()}
    info = {"size": SIZE, "layers": layers[:n], "pictures": pics,
            "source": "Poly Haven (Dimitrios Savva, Amal Kumar, Rob Tuytel, Rico Cilliers, Jenelle van Heerden) and ambientCG, CC0; the pictures: accra_pipeline/barart.py"}
    if os.environ.get("SHEET"):
        proof(n, Path(os.environ["SHEET"]))
    if os.environ.get("PROOF_ONLY"):
        jf.write_text(json.dumps(info, separators=(",", ":")) + "\n")
        return
    lay = lambda a, b: [str(WORK / f"bar_{i:02d}.png") for i in range(a, b)]
    for i in range(n):
        im = Image.open(WORK / f"bar_{i:02d}.png")
        if i < len(SCANS) and SCANS[i][2] == "paint":           # (what lies under the paint keeps its colour: Pillow weighs an RGBA picture by its alpha)
            h = Image.merge("RGBA", (*im.convert("RGB").resize((SIZE // 2, SIZE // 2), Image.LANCZOS).split(), im.getchannel("A").resize((SIZE // 2, SIZE // 2), Image.LANCZOS)))
        else:
            h = im.resize((SIZE // 2, SIZE // 2), Image.LANCZOS)
        h.save(WORK / f"bar_h{i:02d}.png")
    # (alpha in every file, or the three would unpack to different formats and could not be one array)
    base = [str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", "-comp_level", "2"]
    # (how hard each is pressed: chosen beside their sources at twice their size, 22 Dec 2026: 5.93 MB to 4.07 on High with
    # the same words to read and the same faces; the pictures are pressed least, they are what is read up close)
    rdo = lambda s, e: ["-selector_rdo_thresh", str(s), "-endpoint_rdo_thresh", str(e)]
    press = [["-q", "65", *rdo(1.5, 1.75)], ["-q", "65", *rdo(1.5, 1.75)], ["-q", "161", *rdo(1.75, 2.0)]]
    jobs = [(f"bar_a{j}", [*press[j], "-srgb", "-force_alpha", *lay(a, b)]) for j, (a, b) in enumerate(zip([0] + SPLIT, SPLIT))]
    jobs.append(("bar_n", ["-q", "100", "-linear", *[str(WORK / f"bar_n{i:02d}.png") for i in range(len(SCANS))]]))
    # (Low: both halves; Medium: the scans' half and the pictures whole, or its name boards are blocks)
    jobs.append(("bar_half", ["-q", "100", *rdo(1.5, 1.75), "-srgb", "-force_alpha", *[str(WORK / f"bar_h{i:02d}.png") for i in range(len(SCANS))]]))
    jobs.append(("bar_half_art", ["-q", "150", *rdo(1.5, 1.75), "-srgb", "-force_alpha", *[str(WORK / f"bar_h{i:02d}.png") for i in range(len(SCANS), n)]]))
    sizes = {}
    run_ = [(t, subprocess.Popen(base + ["-output_file", str(OUT / f"{t}.ktx2"), *a], stdout=subprocess.DEVNULL)) for t, a in jobs]
    for t, p in run_:
        if p.wait():
            raise SystemExit(f"basisu failed on {t}")
        sizes[t] = (OUT / f"{t}.ktx2").stat().st_size
        print(f"  {t}.ktx2: {sizes[t] / 1e6:.2f} MB", file=sys.stderr)
    print(f"  High and Ultra {sum(v for k, v in sizes.items() if 'half' not in k) / 1e6:.2f} MB, Medium {(sizes['bar_half'] + sizes[f'bar_a{len(SPLIT) - 1}']) / 1e6:.2f} MB, "
          f"Low {(sizes['bar_half'] + sizes['bar_half_art']) / 1e6:.2f} MB", file=sys.stderr)
    info["bytes"] = sizes
    jf.write_text(json.dumps(info, separators=(",", ":")) + "\n")


def proof(n: int, f: Path) -> None:
    w, cols = 480, 6
    im = Image.new("RGB", (cols * w, -(-n // cols) * w), (60, 90, 60))
    for i in range(n):
        a = Image.open(WORK / f"bar_{i:02d}.png")
        rgb = a.convert("RGB") if i < len(SCANS) and SCANS[i][2] != "hole" else Image.alpha_composite(Image.new("RGBA", a.size, (70, 110, 80, 255)), a).convert("RGB")
        if i < len(SCANS) and SCANS[i][2] == "paint" or i == 11:      # (its paint in a colour, to see where it goes)
            v = to_lin(np.asarray(a).astype(np.float32) / 255)
            m = np.asarray(a)[..., 3:4].astype(np.float32) / 255
            c = np.array([[0.05, 0.28, 0.45]], np.float32)
            rgb = Image.fromarray((to_srgb(np.clip(v[..., :3] * (1 - m + m * c * 2), 0, 1)) * 255).astype(np.uint8))
        im.paste(rgb.resize((w - 4, w - 4), Image.LANCZOS), ((i % cols) * w, (i // cols) * w))
    im.save(f, quality=90)


if __name__ == "__main__":
    run()
